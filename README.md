# irc-parser

awful js irc msg parser for my personal use

## list

- passed ircv3 tests
- verbose constants

## example

useful for twitch chat

```js
import { parse, stringify } from "./IRCParser.js";

const timefmt = new Intl.DateTimeFormat("ja-JP", { timeStyle: "short" });

const twitch = new WebSocket("wss://irc-ws.chat.twitch.tv:443");

twitch.addEventListener("open", (event) => {
	event.target.send(
		stringify({
			verb: "CAP",
			params: ["REQ", "twitch.tv/tags"],
		}),
	);
	event.target.send(
		stringify({
			verb: "NICK",
			params: [`justinfan${Math.trunc(Math.random() * 10000)}`],
		}),
	);
	event.target.send(
		stringify({
			verb: "JOIN",
			params: ["#stylishnoob4"],
		}),
	);
});

twitch.addEventListener("message", (event) => {
	const message = parse(event.data);
	switch (message.verb) {
		case "PING":
			event.target.send(
				stringify({
					...message,
					verb: Verbs.PONG,
				}),
			);
			return;
		case "PRIVMSG":
			console.log(
				`${timefmt.format(Date.now())} ${Number(message.tags.subscriber) ? "🈵" : ""}${Number(message.tags.mod) ? "⚔" : ""}${message.tags.badges.includes("premium") ? "👑" : ""}${message.tags.badges.includes("bits") ? "💸" : ""}${message.tags["display-name"]}${message.tags["display-name"] === message.source.nick ? "" : ` (${message.source.nick})`}: ${message.params.at(-1)}`,
			);
			return;
		default:
			return;
	}
});
```
