// Generate the static Pages artifact, including bot-readable metadata and the share card.
// No build tools or browser automation are shipped to guests.
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const out = path.join(root, "_site");
const data = require("../data.json");
const { wedding_date, wedding_muhurath } = data;
const { groom, bride, wedding_venue } = data.en;
const names = groom.name + " & " + bride.name;
const date = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "long",
	year: "numeric",
	timeZone: "UTC",
}).format(new Date(wedding_date + "T00:00:00Z"));
const time = wedding_muhurath + " IST";
const alt =
	groom.name +
	" Weds " +
	bride.name +
	" · " +
	date +
	" at " +
	time +
	" · " +
	wedding_venue +
	".";
const escape = (str) =>
	str
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
const title = escape(names) + " · Wedding Invitation";
const html = fs
	.readFileSync(path.join(root, "index.html"), "utf8")
	.replace(/<title>.*?<\/title>/, () => "<title>" + title + "</title>")
	.replace(
		/(property="og:title"\s+content=")[^"]*/,
		(_, start) => start + title,
	)
	.replace(
		/(property="og:image:alt"\s+content=")[^"]*/,
		(_, start) => start + escape(alt),
	);

fs.mkdirSync(out, { recursive: true });
for (const file of [
	"data.json",
	"invitation.css",
	"js",
	"assets",
	"favicon.svg",
	"favicon.png",
	"song.mp3",
]) {
	const source = path.join(root, file);
	if (file === "song.mp3" && !fs.existsSync(source)) continue;
	fs.cpSync(source, path.join(out, file), { recursive: true });
}
fs.writeFileSync(path.join(out, "index.html"), html);

async function render() {
	const browser = await chromium.launch(
		process.env.BROWSER_CHANNEL
			? { channel: process.env.BROWSER_CHANNEL }
			: {},
	);
	try {
		const page = await browser.newPage({
			viewport: { width: 1200, height: 630 },
			reducedMotion: "reduce",
		});
		const base = "https://invitation.test/";
		await page.route("**/*", (route) => {
			const url = new URL(route.request().url());
			if (
				["fonts.googleapis.com", "fonts.gstatic.com"].includes(
					url.hostname,
				)
			)
				return route.continue();
			if (url.origin + "/" !== base || url.pathname === "/song.mp3")
				return route.abort();
			const file = path.resolve(
				out,
				"." + (url.pathname === "/" ? "/index.html" : url.pathname),
			);
			if (!file.startsWith(out + path.sep) || !fs.existsSync(file))
				return route.abort();
			return route.fulfill({ path: file });
		});
		await page.goto(base, { waitUntil: "domcontentloaded" });
		await page.waitForSelector("#loading", {
			state: "hidden",
			timeout: 10000,
		});
		await page.addStyleTag({ path: path.join(__dirname, "preview.css") });
		await page.evaluate(
			async ({ names, date, time, venue }) => {
				const card = document.createElement("div");
				card.id = "card";
				const portrait = document
					.querySelector(".portrait img")
					.cloneNode();
				portrait.loading = "eager";
				card.append(portrait);
				function line(style, text) {
					const node = document.createElement("div");
					node.className = style;
					node.textContent = text;
					card.append(node);
				}
				line("label", "Wedding Invitation");
				line("name", names[0]);
				line("amp", "Weds");
				line("name", names[1]);
				line("when", date + "  ·  " + time);
				const parts = venue.split(", ");
				line(
					"where",
					parts.length > 2 ? parts.slice(0, -2).join(", ") : venue,
				);
				if (parts.length > 2) line("city", parts.slice(-2).join(", "));
				document.querySelector(".hero").append(card);
				await Promise.all([
					portrait.decode(),
					document.querySelector(".coast img").decode(),
					document.fonts.ready,
				]);
				for (const node of card.querySelectorAll("div")) {
					let size = parseFloat(getComputedStyle(node).fontSize);
					while (node.offsetWidth > 590 && size > 14)
						node.style.fontSize = --size + "px";
					if (
						node.offsetWidth > 590 ||
						node.getBoundingClientRect().bottom > 620
					)
						throw Error(
							"Preview text needs more room: " + node.textContent,
						);
				}
			},
			{
				names: [groom.name, bride.name],
				date,
				time,
				venue: wedding_venue,
			},
		);
		const image = await page.screenshot({
			type: "jpeg",
			quality: 94,
			path: path.join(out, "wedding-preview.jpg"),
		});
		if (image.length > 600000) throw Error("Share image exceeds 600 KB");
		console.log("Built _site with preview:", alt);
	} finally {
		await browser.close();
	}
}
render().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
