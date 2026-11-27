// @ts-check

/**
 * IRCParser
 * @author MonogoiNoobs
 * @license SPDX-License-Identifier: MIT
 */

const hostRegExp =
	/^(?:localhost|(?:[12]\d{2}|[1-9]\d|[1-9])(?:\.(?:[12]\d{2}|[1-9]\d|\d)){3}|(?:(?:[^\s_-]\S*[^\s_-]|\S)(?:\.[^\s_-]?\S*[^\s_-]?)+))$/iu;

/**
 * @typedef {{} | {verb?: string, params?: string[], source?: {nick: string, user?: string, host?: string, toString: () => string}, tags?: {string: string}}} IRCObject
 */

/**
 * @param {string} arg
 */
const escapeIRCTagComponent = (arg) => {
	return Array.from(arg)
		.flatMap((v) => {
			switch (v) {
				case "\\":
					return ["\\", "\\"];
				case " ":
					return ["\\", "s"];
				case ";":
					return ["\\", ":"];
				case "\r":
					return ["\\", "r"];
				case "\n":
					return ["\\", "n"];
				default:
					return [v];
			}
		})
		.join("");
};

/**
 * @param {string} arg
 */
const unescapeIRCTagComponent = (arg) => {
	const array = Array.from(arg).map((v) => [v]);

	const unescapeComponent = (
		/** @type {number} */ i,
		/** @type {string[]} */ arr,
	) => {
		if (i + 1 === arr.length) return [];

		switch (arr.at(i + 1).at(0)) {
			case ":":
				return ";";
			case "s":
				return " ";
			case "n":
				return "\n";
			case "r":
				return "\r";
			default:
				return arr.at(i + 1).at(0);
		}
	};

	for (const [i, v] of array.entries()) {
		if (v.at(0) !== "\\") continue;
		v[0] = unescapeComponent(i, array);
		array[i + 1] = [];
	}

	return array.flat().join("");
};

/**
 * Parse tags.
 * @param {string} str Tags
 */
const parseTags = (str) =>
	Object.fromEntries(
		str.split(";").map((v) => {
			let [key, ...value] = unescapeIRCTagComponent(v).split("=");
			value = value.length ? value.join("") : "";
			return [key, value];
		}),
	);

/**
 *
 * @param {string} prop
 * @param {string} input
 * @param {string} output
 * @param {string} delimiter
 * @returns
 */
const popDatumAfterDelimiterTo = (prop, input, output, delimiter) => {
	const delimiterPos = input.indexOf(delimiter);
	if (delimiterPos !== -1) {
		output[prop] = input.slice(delimiterPos + 1);
		input = input.slice(0, delimiterPos);
	}
	return [input, output];
};

/**
 * Parses a source.
 * @param {string} arg Source
 */
const parseSource = (arg) => {
	let result = {};
	let nick = arg;

	if (!(nick.includes("!") || nick.includes("@"))) {
		const onlyNick = { nick };
		Object.defineProperty(onlyNick, "toString", {
			value: () => nick,
			enumerable: false,
		});
		return onlyNick;
	}

	[nick, result] = popDatumAfterDelimiterTo("host", nick, result, "@");
	[nick, result] = popDatumAfterDelimiterTo("user", nick, result, "!");

	if (Object.hasOwn(result, "host") && !hostRegExp.test(result.host))
		throw new TypeError("Invalid host");

	result = {
		nick,
		...result,
	};

	Object.defineProperty(result, "toString", {
		value: () => arg,
		enumerable: false,
	});

	return result;
};

/**
 * Parses an IRC message.
 * The message *shall* end with CR+LF.
 * @param {string} arg IRC message
 * @returns {IRCObject} IRC object
 * @example
 * const data = parse(":john@example.com PRIVMSG #general :hi guys\r\n");
 * if (data.verb === "PRIVMSG")
 *   console.log(`<${data.source.nick}>: ${data.params.at(-1)}`);
 *   //=> "<john>: hi guys"
 */
export const parse = (arg) => {
	if (!arg.trim()) return {};

	if (!arg.endsWith("\r\n")) throw new Error("Invalid syntax");

	arg = arg.replace(/\r\n$/u, "");

	const result = {
		verb: "",
		params: [],
	};

	parsing: for (
		let split = arg.split(" "), v = split.shift(), hasGotVerb = false;
		v !== void 0;
		v = split.shift()
	) {
		switch (v.at(0)) {
			case "@":
				result.tags = parseTags(v.slice(1));
				break;

			case ":":
				if (hasGotVerb) {
					result.params.push([v, ...split].join(" ").slice(1));
					break parsing;
				}
				result.source = parseSource(v.slice(1));
				break;

			default:
				if (!v) break;
				if (hasGotVerb) {
					result.params.push(v);
					break;
				}
				result.verb = v;
				hasGotVerb = true;
				break;
		}
	}

	if (!result.params.length) delete result.params;

	return result;
};

/**
 * Builds an IRC message from a valid IRC object JSON.
 * @param {IRCObject} obj A valid IRC object JSON.
 * @example
 * const ws = new WebSocket("wss://irc.example.net:1234");
 * ws.addEventListener("message", event => {
 *   const received = parse(event.data);
 *   switch (received.verb) {
 *     case "PING":
 *       event.target.send(stringify({
 *         ...received,
 *         verb: "PONG",
 *       }));
 *       break;
 *   default:
 *     throw new Error("Unknown verb received");
 *   }
 * });
 */
export const stringify = (obj) => {
	let result = "";

	if (Object.hasOwn(obj, "tags") && Object.keys(obj.tags).length) {
		result += "@";
		result += Object.entries(obj.tags)
			.map((v) =>
				[
					escapeIRCTagComponent(v.at(0)),
					v.at(1) ? escapeIRCTagComponent(v.at(1)) : [],
				].flat(),
			)
			.map((v) => v.join("="))
			.join(";");
		result += " ";
	}

	if (Object.hasOwn(obj, "source")) {
		result += ":";

		if (typeof obj.source === "string") {
			result += obj.source;
		} else {
			result += Object.hasOwn(obj.source, "nick") ? obj.source.nick : "";
			result += Object.hasOwn(obj.source, "user") ? `!${obj.source.user}` : "";
			result += Object.hasOwn(obj.source, "host") ? `@${obj.source.host}` : "";
			if (
				Object.hasOwn(obj.source, "host") &&
				!hostRegExp.test(obj.source.host)
			)
				throw new TypeError("Invalid host");
		}

		result += " ";
	}

	result += `${obj.verb}`;

	if (Object.hasOwn(obj, "params")) {
		result += " ";
		result += obj.params
			.map((v) => {
				if (v.includes(" ") && v !== obj.params.at(obj.params.length - 1))
					throw new Error("Invalid params");
				return v === obj.params.at(obj.params.length - 1) ? `:${v}` : v;
			})
			.join(" ");
	}

	return `${result}\r\n`;
};

/**
 * Retrieves a mask RegExp.
 * @param {string} maskSource An IRC source mask.
 * @example
 * const myMask = mask("gr?y!?@*");
 * console.assert(myMask.test("gray!~@example.net"));
 * console.assert(myMask.test("grey!#@adm.example.net"));
 */
export const mask = (maskSource) =>
	new RegExp(
		`^${maskSource
			.replaceAll(/([[\]!])/gu, "\\$&")
			.replaceAll(/\*/gu, ".*")
			.replaceAll(/\?/gu, ".")}$`,
	);
