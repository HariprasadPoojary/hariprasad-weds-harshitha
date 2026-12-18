"use strict";

const $ = (selector) => document.querySelector(selector);
const motion = {
	hintStart: 350,
	hintInterval: 1750,
};
const smooth = (x) => x * x * (3 - 2 * x);

function wireScrollLinks() {
	let frame;
	const stop = () => cancelAnimationFrame(frame);
	for (const type of [
		"wheel",
		"touchstart",
		"pointerdown",
		"keydown",
		"popstate",
		"pagehide",
	]) {
		window.addEventListener(type, stop, { passive: true });
	}

	function glide(event) {
		if (
			event.defaultPrevented ||
			event.button !== 0 ||
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			event.altKey
		)
			return;
		const { hash } = event.currentTarget;
		const target = $(hash);
		if (!target) return;
		event.preventDefault();
		stop();
		if (location.hash !== hash) history.pushState(null, "", hash);

		const start = scrollY;
		const distance = target.getBoundingClientRect().top;
		const screens = Math.abs(distance) / innerHeight;
		const duration = Math.min(1800, 700 + 200 * screens);
		const began = performance.now();
		function step(now) {
			const progress = Math.max(0, Math.min(1, (now - began) / duration));
			// Apply one eased position per frame, without restarting native smooth scrolling.
			window.scrollTo({
				top: start + distance * smooth(progress),
				behavior: "instant",
			});
			if (progress < 1) frame = requestAnimationFrame(step);
			else target.focus({ preventScroll: true });
		}
		frame = requestAnimationFrame(step);
	}
	$(".down").addEventListener("click", glide);
	$(".back").addEventListener("click", glide);
}

// Let the automatic greeting finish before drawing attention to the scenery.
async function playHints() {
	const hero = $(".hero");
	const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
	const greetings = [...hero.querySelectorAll(".visitor")].flatMap((el) =>
		el.getAnimations(),
	);
	await Promise.allSettled(greetings.map((animation) => animation.finished));
	await wait(motion.hintStart);
	for (const selector of [
		".bell",
		".name-trigger",
		".palm",
		".river-touch",
	]) {
		if (document.hidden || hero.getBoundingClientRect().bottom <= 0) return;
		if (selector === ".name-trigger") {
			for (const name of hero.querySelectorAll(selector)) {
				const spark = document.createElement("i");
				spark.className = "glint";
				spark.setAttribute("aria-hidden", "true");
				name.append(spark);
				const sweep = spark.animate(
					[
						{ left: "0%", top: "55%", opacity: 0 },
						{ left: "40%", top: "12%", opacity: 1 },
						{ left: "72%", top: "40%", opacity: 1 },
						{ left: "95%", top: "25%", opacity: 0 },
					],
					{
						duration: 1000,
						delay: name.dataset.field === "bride" ? 550 : 0,
						fill: "both",
					},
				);
				sweep.onfinish = () => spark.remove();
			}
		} else {
			const target = hero.querySelector(selector);
			if (
				target &&
				!target.matches(":active") &&
				!target.closest(".swinging")
			) {
				target.dispatchEvent(new Event("preview"));
			}
		}
		await wait(motion.hintInterval);
	}
}

function animate() {
	wireScrollLinks();
	const hero = $(".hero"),
		count = $(".count"),
		devotion = $(".devotion");
	const lamps = [...document.querySelectorAll(".lamp")].map(wireLamp);
	wireScenery(hero);
	const eventDates = [...document.querySelectorAll(".event-date")];
	function addGlints(parent, points) {
		points.forEach(([x, y], i) => {
			const star = document.createElement("i");
			star.className = "glint";
			star.setAttribute("aria-hidden", "true");
			star.style.cssText =
				"left:" +
				x +
				"%;top:" +
				y +
				"%;animation-delay:-" +
				i * 0.61 +
				"s";
			parent.append(star);
		});
	}
	addGlints($(".portrait"), [
		[36, 13],
		[60, 21],
		[77, 48],
		[22, 67],
	]);
	addGlints(devotion, [
		[5, 32],
		[16, 5],
		[70, 4],
		[94, 30],
		[99, 64],
		[9, 85],
	]);
	addGlints(hero, [
		[7, 19],
		[87, 14],
		[18, 58],
		[94, 46],
		[8, 78],
		[80, 83],
		[72, 24],
		[28, 12],
	]);
	const protectNames = petalSky($("#petal-sky"));
	const invitation = $("#invitation"),
		lamp = $(".lamp"),
		track = $(".devotion-track"),
		families = $("#invitation .pair"),
		names = $(".couple-names");
	const clamp = (x) => Math.max(0, Math.min(1, x));
	let frame;
	function draw() {
		frame = null;
		const height = innerHeight;
		const cover = hero.getBoundingClientRect();
		const scene = track.getBoundingClientRect();
		const portrait = devotion.getBoundingClientRect();
		const chainBase =
			portrait.top +
			lamp.offsetTop -
			invitation.getBoundingClientRect().top;
		const lampWidth = lamp.getBoundingClientRect().width;
		const pairTop = families.getBoundingClientRect().top;
		const nameArea = names.getBoundingClientRect();
		protectNames?.(nameArea);
		const offset = count.getBoundingClientRect().top;
		const dates = eventDates.map((el) => el.getBoundingClientRect().top);

		// The names part on the first swipe while the painted shoreline moves closer.
		const exit = clamp(-cover.top / cover.height);
		const split = clamp(exit / 0.46);
		hero.style.setProperty("--part", split * 26 + "vw");
		hero.style.setProperty("--ink-opacity", 1 - smooth(split));
		hero.style.setProperty("--zoom", 1 + 0.24 * exit);
		hero.style.setProperty(
			"--drift",
			Math.max(0, -cover.top) * 0.23 + "px",
		);

		// Track the wrapper even while the portrait is pinned in the viewport.
		const progress = clamp((height - scene.top) / (height + scene.height));
		const arrival = smooth(
			clamp((height * 0.82 - scene.top) / (height * 0.6)),
		);
		devotion.style.setProperty("--orbit", (progress - 0.5) * 255 + "deg");
		// Suspend each lamp from the section's top edge, even during sticky scrolling.
		const drop = (arrival - 1) * 94;
		const chain = Math.max(0, chainBase + drop);
		const visible = portrait.top < height + 100 && portrait.bottom > -250;
		devotion.style.setProperty("--drop", drop + "px");
		devotion.style.setProperty("--chain", chain + "px");
		for (const update of lamps) update(chain, lampWidth, visible);
		devotion.style.setProperty("--halo", 0.6 + 0.4 * arrival);
		devotion.style.setProperty("--size", 0.5 + 0.54 * arrival);
		devotion.style.setProperty("--lift", (1 - arrival) * 24 + "px");
		names.style.setProperty(
			"--underline",
			smooth(clamp((height - nameArea.top) / (height * 0.3))),
		);
		const meet = smooth(clamp((height - pairTop) / (height * 0.32)));
		families.style.setProperty(
			"--slide",
			(meet - 1) * Math.min(180, innerWidth * 0.32) + "px",
		);
		eventDates.forEach((date, i) => {
			const shown = smooth(clamp((height - dates[i]) / (height * 0.37)));
			date.style.setProperty("--rule", shown);
			date.style.setProperty("--date-scale", 0.58 + 0.42 * shown);
		});
		count.style.setProperty("--turn", (1 - offset / height) * 144 + "deg");
	}
	function schedule() {
		if (!frame) frame = requestAnimationFrame(draw);
	}
	draw();
	addEventListener("scroll", schedule, { passive: true });
	addEventListener("resize", schedule);
	addEventListener("pageshow", schedule);
	document.fonts.ready.then(schedule);
	document.addEventListener("transitionend", (event) => {
		if (
			event.target.matches(".reveal") &&
			event.propertyName === "transform"
		)
			schedule();
	});
	const targets = document.querySelectorAll(
		".intro,.events h2,.venue,footer",
	);
	if ("IntersectionObserver" in window) {
		const activity = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					entry.target.classList.toggle(
						"paused",
						!entry.isIntersecting,
					);
				}
			},
			{ rootMargin: "60px" },
		);
		document
			.querySelectorAll(".hero, .devotion, .events, footer")
			.forEach((el) => activity.observe(el));
		const observer = new IntersectionObserver((entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				entry.target.classList.remove("pending");
				observer.unobserve(entry.target);
			}
		});
		targets.forEach((el) => {
			if (el.getBoundingClientRect().top < innerHeight) return;
			el.classList.add("reveal", "pending");
			observer.observe(el);
		});
	}
}
