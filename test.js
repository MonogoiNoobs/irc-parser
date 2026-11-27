// @ts-check

/**
 * IRCParser tests
 * @author MonogoiNoobs
 * @license SPDX-License-Identifier: MIT
 */

import { describe, it } from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { parse, stringify, mask as maskIRC } from "./src/IRCParser.js";
import { load } from "js-yaml";

const getTestData = async (/** @type {string} */ path) =>
	load(new TextDecoder().decode(await readFile(path))).tests;

describe("stringify()", async () => {
	for (const test of await getTestData("./parser-tests/tests/msg-join.yaml"))
		it(test.desc, () =>
			assert.partialDeepStrictEqual(test.matches, [
				stringify(test.atoms).replace(/\r\n$/, ""),
			]),
		);
});

describe("parse()", async () => {
	for (const test of await getTestData("./parser-tests/tests/msg-split.yaml")) {
		it(test.input, () => {
			const data = parse(`${test.input}\r\n`);
			if (Object.hasOwn(data, "source")) data.source = data.source.toString();
			assert.deepStrictEqual(data, test.atoms);
		});
	}
});

describe("User data parsing", async () => {
	for (const test of await getTestData(
		"./parser-tests/tests/userhost-split.yaml",
	))
		it(test.source, () =>
			assert.deepStrictEqual(
				parse(`:${test.source} TEST\r\n`).source,
				test.atoms,
			),
		);
});

describe("Hostname validation", async () => {
	for (const test of await getTestData(
		"./parser-tests/tests/validate-hostname.yaml",
	))
		it(test.host, () => {
			const isValid = (/** @type {string} */ arg) => {
				try {
					stringify({
						source: {
							nick: "a",
							host: arg,
						},
						verb: "COMMAND",
					});
				} catch {
					return false;
				}
				return true;
			};

			assert.strictEqual(isValid(test.host), test.valid);
		});
});

describe("mask()", async () => {
	for (const test of await getTestData("./parser-tests/tests/mask-match.yaml"))
		it(test.mask, () => {
			const mask = maskIRC(test.mask);
			for (const match of test.matches) assert.ok(mask.test(match));
			for (const fail of test.fails) assert.ok(!mask.test(fail));
		});
});
