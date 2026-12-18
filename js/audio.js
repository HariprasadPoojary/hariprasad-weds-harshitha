"use strict";

// Place song.mp3 next to index.html to replace the built-in melody.
const player = new Audio();
player.preload = "auto";
player.autoplay = true;
player.loop = true;
player.volume = 0.48;
const music = $("#music");
let wanted = true;
function status(playing, blocked = false) {
	music.setAttribute("aria-pressed", String(playing));
	music.title = document.documentElement.lang === "kn"
		? (playing ? "ಸಂಗೀತ ನಿಲ್ಲಿಸಿ" : "ಸಂಗೀತ ಆಲಿಸಿ")
		: (playing ? "Pause music" : blocked ? "Tap for music" : "Play music");
	music.setAttribute("aria-label", music.title);
}
// A soft plucked pentatonic melody over a drone, rendered once as a looping WAV.
function melody() {
	const rate = 22050,
		beat = 11025,
		length = beat * 48;
	const buffer = new ArrayBuffer(44 + length * 2),
		header = new DataView(buffer);
	function label(at, s) {
		for (let i = 0; i < s.length; i++)
			header.setUint8(at + i, s.charCodeAt(i));
	}
	label(0, "RIFF");
	label(8, "WAVEfmt ");
	label(36, "data");
	[
		[4, 36 + length * 2],
		[16, 16],
		[24, rate],
		[28, rate * 2],
		[40, length * 2],
	].forEach(([i, v]) => header.setUint32(i, v, true));
	[
		[20, 1],
		[22, 1],
		[32, 2],
		[34, 16],
	].forEach(([i, v]) => header.setUint16(i, v, true));
	const pcm = new Int16Array(buffer, 44);
	function pluck(step, note, volume) {
		const freq = 293.665 * 2 ** (note / 12);
		for (let i = 0; i < rate * 3; i++) {
			const t = i / rate,
				a = 2 * Math.PI * freq * t;
			pcm[(step * beat + i) % length] +=
				volume *
				Math.min(1, t * 60) *
				Math.exp(-2.4 * t) *
				(Math.sin(a) + 0.27 * Math.sin(2 * a) + 0.11 * Math.sin(3 * a));
		}
	}
	for (let i = 0; i < 48; i += 3) pluck(i, i % 6 ? -17 : -24, 4300);
	[
		0,
		2,
		4,
		7,
		null,
		9,
		7,
		4,
		2,
		4,
		null,
		null,
		4,
		7,
		9,
		12,
		null,
		14,
		12,
		9,
		7,
		9,
		null,
		null,
		12,
		14,
		16,
		14,
		12,
		9,
		7,
		null,
		4,
		7,
		9,
		null,
		7,
		4,
		2,
		4,
		2,
		-3,
		0,
		null,
		null,
		null,
		null,
		null,
	].forEach((n, i) => {
		if (n !== null) pluck(i, n, 8500);
	});
	return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}
function play() {
	if (!wanted || !player.paused) return;
	player.play().catch((error) => {
		if (!player.paused || error.name === "AbortError") return;
		status(false, wanted && error.name === "NotAllowedError");
	});
}
player.onplaying = () => status(true);
player.onpause = () => status(false);
music.onclick = () => {
	wanted = player.paused;
	player.autoplay = wanted;
	if (wanted) play();
	else player.pause();
};
// If audible autoplay was denied, retry inside a trusted user gesture.
// Skip the music control so its click cannot immediately undo playback.
function unlock(event) {
	if (!music.contains(event.target)) play();
}
for (const type of [
	"pointerdown",
	"pointerup",
	"touchend",
	"keydown",
	"click",
]) {
	document.addEventListener(type, unlock, {
		capture: true,
		passive: true,
	});
}

// Always load the couple's song first, even if autoplay needs a tap.
// Only an actual media failure should select the built-in tune.
player.onerror = () => {
	player.onerror = null;
	console.warn(
		"Could not play song.mp3. Using the built-in melody.",
		player.error,
	);
	player.src = melody();
	play();
};
player.src = "./song.mp3";
play();
