/* ============================================================
   Portfolio interactions
   ------------------------------------------------------------
   1. Theme switch (persisted, drives the canvas palette too)
   2. Hero canvas: drifting feature points + live "detections"
   3. Scroll reveal, nav state, reading progress
   4. Writing: search, tag filter, progressive disclosure
   5. Card spotlight, keyboard shortcuts
   6. Hero brain map: a tiny force layout over the generated graph
   7. Footer year
   ============================================================ */

(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* The writing archive list is generated from content/writing/posts.json
     (see tools/build-writing.mjs) into writing/posts.js. */
  var POSTS = (typeof window !== "undefined" && window.WRITING_POSTS) || [];

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ── 1. Theme ───────────────────────────────────────────── */
  (function theme() {
    var root = document.documentElement;
    var btn = document.getElementById("themeToggle");
    var meta = document.querySelector('meta[name="theme-color"]');

    function apply(name, persist) {
      root.setAttribute("data-theme", name);
      if (meta) meta.setAttribute("content", name === "light" ? "#f4e9d6" : "#0c0b0a");
      if (btn) {
        btn.setAttribute("aria-pressed", name === "light" ? "true" : "false");
        btn.setAttribute("aria-label", name === "light" ? "Switch to dark theme" : "Switch to light theme");
        btn.setAttribute("title", name === "light" ? "Switch to dark theme" : "Switch to light theme");
      }
      if (persist) {
        try { localStorage.setItem("theme", name); } catch (e) {}
      }
      try {
        document.dispatchEvent(new CustomEvent("themechange", { detail: name }));
      } catch (e) {
        var evt = document.createEvent("Event");
        evt.initEvent("themechange", true, true);
        document.dispatchEvent(evt);
      }
    }

    var themeTimer;

    /* View Transitions gives a real cross-fade (gradients included);
       otherwise fall back to transitioning the colour properties. */
    function commit(next) {
      /* Reduced motion: swap instantly, no cross-fade at all. */
      if (reduced) {
        apply(next, true);
        return;
      }
      if (typeof document.startViewTransition === "function") {
        document.startViewTransition(function () { apply(next, true); });
        return;
      }
      root.classList.add("is-theming");
      apply(next, true);
      clearTimeout(themeTimer);
      themeTimer = setTimeout(function () {
        root.classList.remove("is-theming");
        /* Force a recalc so the final colours are committed cleanly. */
        void root.offsetWidth;
      }, 480);
    }

    var stored = null;
    try { stored = localStorage.getItem("theme"); } catch (e) {}
    apply(stored === "dark" ? "dark" : "light", false);

    /* Delegated so the handler survives any re-render of the button. */
    document.addEventListener("click", function (e) {
      var trigger = e.target && e.target.closest ? e.target.closest("#themeToggle") : null;
      if (!trigger) return;
      commit(root.getAttribute("data-theme") === "light" ? "dark" : "light");
    });
  })();

  /* ── 1b. Background music (Halo theme opener + 5 tracks) ── */
  (function music() {
    /* Track 1 is the default opener. Titles are the song names shown in the bar. */
    var TRACKS = [
      { title: "Halo Theme",    src: "/assets/audio/00-halo-theme.mp3" },
      { title: "Coma",          src: "/assets/audio/01-coma.mp3" },
      { title: "Light's Theme", src: "/assets/audio/02-lights-theme.mp3" },
      { title: "L's Theme",     src: "/assets/audio/03-ls-theme.mp3" },
      { title: "Aruarian Dance",src: "/assets/audio/04-aruarian-dance.mp3" },
      { title: "Unravel",       src: "/assets/audio/05-unravel-piano.mp3" }
    ];
    var TARGET_VOL = 0.28;
    var KEY_ON = "music";
    var KEY_IDX = "musicTrack";
    var KEY_TIME = "musicTime";
    var KEY_LOOP = "musicLoop";
    /* Bumped when the playlist changed, so returning visitors also open on Halo. */
    var KEY_VER = "musicPlaylist";
    var VER = "2";

    var index = 0;
    try {
      if (localStorage.getItem(KEY_VER) !== VER) {
        localStorage.setItem(KEY_VER, VER);
        localStorage.setItem(KEY_IDX, "0");
        sessionStorage.setItem(KEY_TIME, "0");
      }
      var savedIdx = parseInt(localStorage.getItem(KEY_IDX) || "0", 10);
      if (savedIdx >= 0 && savedIdx < TRACKS.length) index = savedIdx;
    } catch (e) {}

    var audio = null;
    var loadedIdx = -1;
    var playing = false;
    var fadeTimer = null;
    var lastSaved = 0;
    var awaitingGesture = false;
    var loop = true;
    try { loop = localStorage.getItem(KEY_LOOP) !== "off"; } catch (e) {}

    function getBar()   { return document.getElementById("musicBar"); }
    function getBtn()   { return document.getElementById("musicToggle"); }
    function getTitle() { return document.getElementById("musicTitle"); }

    function render(isPlaying) {
      var bar = getBar();
      var btn = getBtn();
      var titleEl = getTitle();
      var track = TRACKS[index];
      var pos = "(" + (index + 1) + "/" + TRACKS.length + ")";

      if (bar) bar.classList.toggle("is-playing", isPlaying);
      if (titleEl) titleEl.textContent = track.title;
      if (btn) {
        btn.setAttribute("aria-pressed", isPlaying ? "true" : "false");
        var action = isPlaying ? "Pause" : "Play";
        btn.setAttribute("aria-label", action + " " + track.title);
        btn.setAttribute("title", action + " — " + track.title + " " + pos);
      }

      var loopBtn = document.getElementById("musicLoop");
      if (loopBtn) {
        var loopLabel = "Loop playlist: " + (loop ? "on" : "off");
        loopBtn.setAttribute("aria-pressed", loop ? "true" : "false");
        loopBtn.setAttribute("aria-label", loopLabel);
        loopBtn.setAttribute("title", loopLabel);
      }
    }

    function saveState() {
      try { localStorage.setItem(KEY_IDX, String(index)); } catch (e) {}
      if (!audio) return;
      try { sessionStorage.setItem(KEY_TIME, String(audio.currentTime || 0)); } catch (e) {}
    }

    function ensureAudio(restoreTime) {
      if (!audio) {
        audio = new Audio();
        audio.preload = "auto";
        audio.volume = 0;

        audio.addEventListener("timeupdate", function () {
          if (!playing || !audio) return;
          var now = Date.now();
          if (now - lastSaved > 1800) {
            lastSaved = now;
            try { sessionStorage.setItem(KEY_TIME, String(audio.currentTime || 0)); } catch (e) {}
          }
        });

        audio.addEventListener("ended", function () {
          if (!playing) return;
          if (loop) { stepTrack(1); return; }
          /* Loop off: finish the last track and wait there instead of wrapping. */
          playing = false;
          render(false);
        });

        audio.addEventListener("pause", function () {
          if (playing && audio && !audio.ended) {
            playing = false;
            render(false);
          }
        });
      }

      if (loadedIdx !== index) {
        loadedIdx = index;
        audio.src = TRACKS[index].src;
        audio.load();

        if (restoreTime) {
          var saved = 0;
          try { saved = parseFloat(sessionStorage.getItem(KEY_TIME) || "0"); } catch (e) {}
          if (saved > 0 && isFinite(saved)) {
            var seek = function () {
              try {
                if (audio.duration && saved < audio.duration) audio.currentTime = saved;
              } catch (e) {}
            };
            if (audio.readyState >= 1) seek();
            else audio.addEventListener("loadedmetadata", seek, { once: true });
          }
        }
      }

      return audio;
    }

    function fadeVolume(target, ms, done) {
      clearInterval(fadeTimer);
      if (!audio) { if (done) done(); return; }
      var steps = 14;
      var start = audio.volume;
      var i = 0;
      fadeTimer = setInterval(function () {
        i++;
        var v = start + (target - start) * (i / steps);
        audio.volume = Math.max(0, Math.min(1, v));
        if (i >= steps) {
          clearInterval(fadeTimer);
          if (done) done();
        }
      }, Math.max(15, Math.round(ms / steps)));
    }

    var GESTURE_EVENTS = ["pointerdown", "click", "touchend", "keydown"];

    function attachGesture() {
      if (awaitingGesture) return;
      awaitingGesture = true;
      for (var i = 0; i < GESTURE_EVENTS.length; i++) {
        document.addEventListener(GESTURE_EVENTS[i], onFirstGesture, true);
      }
    }

    function detachGesture() {
      if (!awaitingGesture) return;
      awaitingGesture = false;
      for (var i = 0; i < GESTURE_EVENTS.length; i++) {
        document.removeEventListener(GESTURE_EVENTS[i], onFirstGesture, true);
      }
    }

    var starting = false;

    function onFirstGesture(e) {
      /* Let clicks on the music bar itself be handled by its own buttons. */
      if (e && e.target && e.target.closest && e.target.closest("#musicBar")) return;
      var muted = false;
      try { muted = localStorage.getItem(KEY_ON) === "off"; } catch (err) {}
      if (muted) { detachGesture(); return; }
      if (!playing && !starting) start(false, true);
    }

    function start(persist, restoreTime) {
      var a = ensureAudio(restoreTime);
      if (persist) {
        try { localStorage.setItem(KEY_ON, "on"); } catch (e) {}
      }
      try { localStorage.setItem(KEY_IDX, String(index)); } catch (e) {}
      starting = true;
      var p;
      try { p = a.play(); } catch (e) { p = null; }
      if (p && typeof p.then === "function") {
        p.then(function () {
          starting = false;
          detachGesture();
          playing = true;
          render(true);
          fadeVolume(TARGET_VOL, 450);
        }).catch(function () {
          /* Autoplay blocked on fresh navigation; resume on first interaction. */
          starting = false;
          playing = false;
          render(false);
          attachGesture();
        });
      } else {
        starting = false;
        detachGesture();
        playing = true;
        render(true);
        fadeVolume(TARGET_VOL, 450);
      }
    }

    function stop(persist) {
      detachGesture();
      if (persist) {
        try { localStorage.setItem(KEY_ON, "off"); } catch (e) {}
      }
      playing = false;
      render(false);
      if (!audio) return;
      saveState();
      fadeVolume(0, 220, function () {
        if (!playing && audio) audio.pause();
      });
    }

    function stepTrack(delta) {
      index = (index + delta + TRACKS.length) % TRACKS.length;
      try {
        localStorage.setItem(KEY_IDX, String(index));
        sessionStorage.setItem(KEY_TIME, "0");
      } catch (e) {}
      loadedIdx = -1;
      if (audio) {
        clearInterval(fadeTimer);
        audio.volume = 0;
      }
      start(true, false);
    }

    /* Persist track & playback position across page transitions. */
    window.addEventListener("pagehide", saveState);
    window.addEventListener("beforeunload", saveState);

    /* Delegated click handlers matching themeToggle. */
    document.addEventListener("click", function (e) {
      if (!e.target || !e.target.closest) return;
      if (e.target.closest("#musicToggle") || e.target.closest("#musicTrack")) {
        if (playing) stop(true);
        else start(true, true);
      } else if (e.target.closest("#musicNext")) {
        stepTrack(1);
      } else if (e.target.closest("#musicPrev")) {
        stepTrack(-1);
      } else if (e.target.closest("#musicLoop")) {
        loop = !loop;
        try { localStorage.setItem(KEY_LOOP, loop ? "on" : "off"); } catch (err) {}
        render(playing);
      }
    });

    /* The opener starts on load; an explicit "off" choice is what persists as muted. */
    (function boot() {
      if (index >= TRACKS.length) index = 0;
      render(false);
      var stored = null;
      try { stored = localStorage.getItem(KEY_ON); } catch (e) {}
      if (stored !== "off") {
        start(false, true);
      }
    })();
  })();

  /* ── 2. Hero canvas ─────────────────────────────────────── */
  (function heroCanvas() {
    var canvas = document.getElementById("viz");
    if (!canvas || reduced) return;

    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var w = 0, h = 0, dpr = 1;
    var points = [], boxes = [], targets = [];
    var C = {};

    function readColors() {
      var cs = getComputedStyle(document.documentElement);
      function get(name) { return cs.getPropertyValue(name).trim(); }
      var isDark = document.documentElement.getAttribute("data-theme") === "dark";
      C = {
        dot: get("--viz-dot"),
        line: get("--viz-line"),
        box: get("--viz-box"),
        boxStrong: get("--viz-box-strong"),
        label: get("--viz-label"),
        labelBg: get("--viz-label-bg"),
        cursor: get("--viz-cursor"),
        cursorLabel: get("--viz-cursor-label"),
        isDark: isDark
      };
    }
    readColors();
    document.addEventListener("themechange", readColors);
    var mouse = { x: -9999, y: -9999, active: false };
    var raf = null, running = false;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      /* A phone repaints this full-bleed canvas every frame. Past 1.5× the
         extra pixels are invisible at that size but cost real fill rate. */
      dpr = Math.min(window.devicePixelRatio || 1, w < 520 ? 1.5 : 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    }

    /* ── Vector Drawings for Detected Objects ── */
    function drawCatSitting(ctx, x, y, bw, bh, isDetected, isDark, t) {
      ctx.save();
      ctx.translate(x, y);
      var strokeColor = isDetected
        ? (isDark ? "rgba(255, 148, 88, 0.95)" : "rgba(168, 62, 24, 0.95)")
        : (isDark ? "rgba(245, 230, 210, 0.32)" : "rgba(60, 38, 24, 0.38)");
      var fillColor = isDetected
        ? (isDark ? "rgba(255, 148, 88, 0.16)" : "rgba(168, 62, 24, 0.12)")
        : (isDark ? "rgba(245, 230, 210, 0.06)" : "rgba(60, 38, 24, 0.07)");
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = fillColor;
      ctx.lineWidth = isDetected ? 1.8 : 1.3;

      // Body silhouette
      ctx.beginPath();
      ctx.moveTo(14, bh - 4);
      ctx.bezierCurveTo(10, bh - 22, 16, bh - 42, 22, bh - 48);
      ctx.lineTo(20, bh - 56);
      ctx.lineTo(26, bh - 68);
      ctx.lineTo(32, bh - 58);
      ctx.lineTo(40, bh - 58);
      ctx.lineTo(46, bh - 68);
      ctx.lineTo(50, bh - 56);
      ctx.bezierCurveTo(58, bh - 44, 62, bh - 22, 54, bh - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tail
      var tailSway = Math.sin(t * 0.002) * 5;
      ctx.beginPath();
      ctx.moveTo(52, bh - 6);
      ctx.bezierCurveTo(66, bh - 10, 68 + tailSway, bh - 34, 60 + tailSway, bh - 42);
      ctx.bezierCurveTo(56 + tailSway, bh - 46, 52, bh - 44, 54, bh - 40);
      ctx.bezierCurveTo(62, bh - 34, 60, bh - 16, 48, bh - 6);
      ctx.fill();
      ctx.stroke();

      // Eyes
      var eyeColor = isDetected ? (isDark ? "#ff9458" : "#a83e18") : strokeColor;
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(28, bh - 53, 1.8, 0, Math.PI * 2);
      ctx.arc(42, bh - 53, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Whiskers
      ctx.beginPath();
      ctx.moveTo(18, bh - 50); ctx.lineTo(6, bh - 53);
      ctx.moveTo(18, bh - 48); ctx.lineTo(6, bh - 48);
      ctx.moveTo(52, bh - 50); ctx.lineTo(64, bh - 53);
      ctx.moveTo(52, bh - 48); ctx.lineTo(64, bh - 48);
      ctx.stroke();

      ctx.restore();
    }

    function drawCatWalking(ctx, x, y, bw, bh, isDetected, isDark, t) {
      ctx.save();
      ctx.translate(x, y);
      var strokeColor = isDetected
        ? (isDark ? "rgba(146, 196, 160, 0.95)" : "rgba(45, 105, 80, 0.95)")
        : (isDark ? "rgba(245, 230, 210, 0.32)" : "rgba(60, 38, 24, 0.38)");
      var fillColor = isDetected
        ? (isDark ? "rgba(146, 196, 160, 0.16)" : "rgba(45, 105, 80, 0.12)")
        : (isDark ? "rgba(245, 230, 210, 0.06)" : "rgba(60, 38, 24, 0.07)");
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = fillColor;
      ctx.lineWidth = isDetected ? 1.8 : 1.3;

      var step = Math.sin(t * 0.003) * 3;
      ctx.beginPath();
      ctx.moveTo(bw - 14, 22);
      ctx.lineTo(bw - 18, 10);
      ctx.lineTo(bw - 24, 18);
      ctx.lineTo(bw - 28, 11);
      ctx.lineTo(bw - 32, 20);
      ctx.bezierCurveTo(bw - 45, 18, 28, 22, 18, 28);
      var tailWave = Math.cos(t * 0.003) * 4;
      ctx.bezierCurveTo(10, 24, 4 + tailWave, 12, 8 + tailWave, 6);
      ctx.bezierCurveTo(12 + tailWave, 6, 12, 26, 16, 32);
      ctx.lineTo(14 - step, bh - 3);
      ctx.lineTo(20 - step, bh - 3);
      ctx.lineTo(24, 34);
      ctx.lineTo(bw - 38, 34);
      ctx.lineTo(bw - 34 + step, bh - 3);
      ctx.lineTo(bw - 28 + step, bh - 3);
      ctx.lineTo(bw - 26, 28);
      ctx.bezierCurveTo(bw - 20, 28, bw - 12, 28, bw - 14, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      var eyeColor = isDetected ? (isDark ? "#92c4a0" : "#2d6950") : strokeColor;
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(bw - 18, 20, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawPerson(ctx, x, y, bw, bh, isDetected, isDark, t) {
      ctx.save();
      ctx.translate(x, y);
      var strokeColor = isDetected
        ? (isDark ? "rgba(214, 160, 170, 0.95)" : "rgba(128, 58, 76, 0.95)")
        : (isDark ? "rgba(245, 230, 210, 0.32)" : "rgba(60, 38, 24, 0.38)");
      var fillColor = isDetected
        ? (isDark ? "rgba(214, 160, 170, 0.16)" : "rgba(128, 58, 76, 0.10)")
        : (isDark ? "rgba(245, 230, 210, 0.06)" : "rgba(60, 38, 24, 0.07)");
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = fillColor;
      ctx.lineWidth = isDetected ? 1.8 : 1.3;

      var cx = bw / 2;
      var breath = Math.sin(t * 0.002) * 1.5;

      var headR = 12;
      var headY = 16 + breath;
      ctx.beginPath();
      ctx.arc(cx, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      var neckY = headY + headR;
      var hipY = neckY + 46;
      var shoulderW = 20;
      var hipW = 14;

      ctx.beginPath();
      ctx.moveTo(cx - shoulderW, neckY + 6);
      ctx.lineTo(cx + shoulderW, neckY + 6);
      ctx.lineTo(cx + hipW, hipY);
      ctx.lineTo(cx - hipW, hipY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      var feetY = bh - 4;
      var kneeY = hipY + (feetY - hipY) * 0.52;
      ctx.beginPath();
      ctx.moveTo(cx - 8, hipY);
      ctx.lineTo(cx - 10, kneeY);
      ctx.lineTo(cx - 11, feetY);
      ctx.moveTo(cx + 8, hipY);
      ctx.lineTo(cx + 10, kneeY);
      ctx.lineTo(cx + 11, feetY);
      ctx.stroke();

      var elbowY = neckY + 24;
      var wristY = neckY + 44;
      ctx.beginPath();
      ctx.moveTo(cx - shoulderW, neckY + 6);
      ctx.lineTo(cx - shoulderW - 5, elbowY);
      ctx.lineTo(cx - shoulderW - 2, wristY);
      ctx.moveTo(cx + shoulderW, neckY + 6);
      ctx.lineTo(cx + shoulderW + 5, elbowY);
      ctx.lineTo(cx + shoulderW + 2, wristY);
      ctx.stroke();

      if (isDetected) {
        var jointColor = isDark ? "#d6a0aa" : "#803a4c";
        var joints = [
          [cx, headY],
          [cx - shoulderW, neckY + 6], [cx + shoulderW, neckY + 6],
          [cx - shoulderW - 5, elbowY], [cx + shoulderW + 5, elbowY],
          [cx - shoulderW - 2, wristY], [cx + shoulderW + 2, wristY],
          [cx - 8, hipY], [cx + 8, hipY],
          [cx - 10, kneeY], [cx + 10, kneeY],
          [cx - 11, feetY], [cx + 11, feetY]
        ];
        ctx.fillStyle = jointColor;
        for (var j = 0; j < joints.length; j++) {
          ctx.beginPath();
          ctx.arc(joints[j][0], joints[j][1], 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    function drawCar(ctx, x, y, bw, bh, isDetected, isDark, t) {
      ctx.save();
      ctx.translate(x, y);
      var strokeColor = isDetected
        ? (isDark ? "rgba(232, 190, 120, 0.95)" : "rgba(138, 93, 20, 0.95)")
        : (isDark ? "rgba(245, 230, 210, 0.32)" : "rgba(60, 38, 24, 0.38)");
      var fillColor = isDetected
        ? (isDark ? "rgba(232, 190, 120, 0.16)" : "rgba(138, 93, 20, 0.10)")
        : (isDark ? "rgba(245, 230, 210, 0.06)" : "rgba(60, 38, 24, 0.07)");
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = fillColor;
      ctx.lineWidth = isDetected ? 1.8 : 1.3;

      var wheelR = 8.5;
      var wheelY = bh - 6;
      var frontWheelX = bw - 24;
      var backWheelX = 26;

      // Car body silhouette
      ctx.beginPath();
      ctx.moveTo(6, bh - 10);
      ctx.lineTo(6, bh - 22);
      ctx.bezierCurveTo(10, bh - 26, 16, bh - 27, 24, bh - 27);
      ctx.lineTo(38, 12);
      ctx.lineTo(bw - 42, 12);
      ctx.lineTo(bw - 24, bh - 25);
      ctx.lineTo(bw - 6, bh - 24);
      ctx.bezierCurveTo(bw - 4, bh - 18, bw - 4, bh - 12, bw - 6, bh - 10);
      ctx.lineTo(frontWheelX + wheelR + 3, bh - 10);
      ctx.arc(frontWheelX, wheelY, wheelR + 3, 0, Math.PI, true);
      ctx.lineTo(backWheelX + wheelR + 3, bh - 10);
      ctx.arc(backWheelX, wheelY, wheelR + 3, 0, Math.PI, true);
      ctx.lineTo(6, bh - 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Wheels
      ctx.fillStyle = isDark ? "#1a1512" : "#5a4534";
      ctx.beginPath();
      ctx.arc(frontWheelX, wheelY, wheelR, 0, Math.PI * 2);
      ctx.arc(backWheelX, wheelY, wheelR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hubcaps
      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(frontWheelX, wheelY, 3, 0, Math.PI * 2);
      ctx.arc(backWheelX, wheelY, 3, 0, Math.PI * 2);
      ctx.fill();

      // Windows
      ctx.beginPath();
      ctx.moveTo(39, 15);
      ctx.lineTo(54, 15);
      ctx.lineTo(54, bh - 25);
      ctx.lineTo(27, bh - 25);
      ctx.closePath();
      ctx.moveTo(58, 15);
      ctx.lineTo(bw - 44, 15);
      ctx.lineTo(bw - 28, bh - 25);
      ctx.lineTo(58, bh - 25);
      ctx.closePath();
      ctx.stroke();

      if (isDetected) {
        ctx.fillStyle = "#ffd9a8";
        ctx.beginPath();
        ctx.arc(bw - 8, bh - 18, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#e8704f";
        ctx.beginPath();
        ctx.arc(8, bh - 19, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    function drawBird(ctx, x, y, bw, bh, isDetected, isDark, t) {
      ctx.save();
      ctx.translate(x, y);
      var strokeColor = isDetected
        ? (isDark ? "rgba(226, 150, 140, 0.95)" : "rgba(150, 66, 86, 0.95)")
        : (isDark ? "rgba(245, 230, 210, 0.32)" : "rgba(60, 38, 24, 0.38)");
      var fillColor = isDetected
        ? (isDark ? "rgba(226, 150, 140, 0.16)" : "rgba(150, 66, 86, 0.10)")
        : (isDark ? "rgba(245, 230, 210, 0.06)" : "rgba(60, 38, 24, 0.07)");
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = fillColor;
      ctx.lineWidth = isDetected ? 1.8 : 1.3;

      var flap = Math.sin(t * 0.005) * 4;

      ctx.beginPath();
      ctx.moveTo(bw - 4, 16);
      ctx.lineTo(bw - 11, 13);
      ctx.bezierCurveTo(bw - 13, 8, bw - 20, 8, bw - 24, 14);
      ctx.bezierCurveTo(bw - 30, 20, 18, 26, 6, 36);
      ctx.lineTo(4, 40);
      ctx.lineTo(12, 36);
      ctx.lineTo(16, 33);
      ctx.lineTo(18, bh - 3);
      ctx.lineTo(24, bh - 3);
      ctx.lineTo(25, 31);
      ctx.bezierCurveTo(bw - 16, 32, bw - 10, 26, bw - 11, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(bw - 20, 17);
      ctx.bezierCurveTo(bw - 28, 16 + flap, 14, 23 + flap, 10, 31);
      ctx.bezierCurveTo(18, 28, bw - 16, 26, bw - 20, 17);
      ctx.fill();
      ctx.stroke();

      var eyeColor = isDetected ? (isDark ? "#e2968c" : "#964256") : strokeColor;
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(bw - 16, 14, 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawDog(ctx, x, y, bw, bh, isDetected, isDark, t) {
      ctx.save();
      ctx.translate(x, y);
      var strokeColor = isDetected
        ? (isDark ? "rgba(214, 150, 90, 0.95)" : "rgba(150, 88, 30, 0.95)")
        : (isDark ? "rgba(245, 230, 210, 0.32)" : "rgba(60, 38, 24, 0.38)");
      var fillColor = isDetected
        ? (isDark ? "rgba(214, 150, 90, 0.16)" : "rgba(150, 88, 30, 0.10)")
        : (isDark ? "rgba(245, 230, 210, 0.06)" : "rgba(60, 38, 24, 0.07)");
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = fillColor;
      ctx.lineWidth = isDetected ? 1.8 : 1.3;

      var wag = Math.sin(t * 0.005) * 6;
      ctx.beginPath();
      ctx.moveTo(bw - 12, 28);
      ctx.lineTo(bw - 24, 20);
      ctx.bezierCurveTo(bw - 28, 8, bw - 38, 12, bw - 34, 28);
      ctx.bezierCurveTo(bw - 40, 36, 26, 36, 18, 44);
      ctx.bezierCurveTo(12, 42, 6 + wag, 22, 12 + wag, 18);
      ctx.bezierCurveTo(16 + wag, 24, 18, 46, 22, 54);
      ctx.lineTo(16, bh - 3);
      ctx.lineTo(24, bh - 3);
      ctx.lineTo(30, 52);
      ctx.lineTo(bw - 30, 52);
      ctx.lineTo(bw - 28, bh - 3);
      ctx.lineTo(bw - 20, bh - 3);
      ctx.lineTo(bw - 18, 38);
      ctx.lineTo(bw - 12, 34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      var eyeColor = isDetected ? (isDark ? "#d6965a" : "#96581e") : strokeColor;
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(bw - 20, 24, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function seed() {
      var count = Math.round((w * h) / 24000);
      count = Math.max(26, Math.min(78, count));
      points = [];
      for (var i = 0; i < count; i++) {
        points.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.24,
          vy: (Math.random() - 0.5) * 0.24,
          r: Math.random() < 0.25 ? 1.8 : 1.15
        });
      }

      // Populate realistic computer vision detection targets on the left side
      var isWide = w >= 860;
      targets = [
        {
          type: "bird",
          label: "bird",
          baseConf: 0.94,
          bw: 50,
          bh: 44,
          x: Math.max(20, isWide ? w * 0.10 : w * 0.08),
          y: Math.max(50, h * 0.11),
          detectedByBox: false,
          detectedByMouse: false
        },
        {
          type: "person",
          label: "person",
          baseConf: 0.97,
          bw: 62,
          bh: 136,
          x: Math.max(24, isWide ? w * 0.06 : w * 0.05),
          y: Math.max(160, h * 0.26),
          detectedByBox: false,
          detectedByMouse: false
        },
        {
          type: "cat_sitting",
          label: "cat",
          baseConf: 0.98,
          bw: 68,
          bh: 72,
          x: Math.max(30, isWide ? w * 0.28 : w * 0.22),
          y: Math.max(240, h * 0.40),
          detectedByBox: false,
          detectedByMouse: false
        },
        {
          type: "car",
          label: "car",
          baseConf: 0.95,
          bw: 114,
          bh: 54,
          x: Math.max(30, isWide ? w * 0.11 : w * 0.08),
          y: Math.max(340, h * 0.58),
          detectedByBox: false,
          detectedByMouse: false
        },
        {
          type: "cat_walking",
          label: "cat",
          baseConf: 0.96,
          bw: 84,
          bh: 56,
          x: Math.max(30, isWide ? w * 0.05 : w * 0.04),
          y: Math.max(430, h * 0.78),
          detectedByBox: false,
          detectedByMouse: false
        }
      ];

      if (isWide && w > 1100) {
        targets.push({
          type: "dog",
          label: "dog",
          baseConf: 0.93,
          bw: 76,
          bh: 68,
          x: Math.max(30, w * 0.24),
          y: Math.max(390, h * 0.68),
          detectedByBox: false,
          detectedByMouse: false
        });
      }

      // Initialize roaming scanning boxes
      boxes = [
        {
          x: targets[0].x - 12,
          y: targets[0].y - 12,
          bw: targets[0].bw + 24,
          bh: targets[0].bh + 24,
          vx: 0.28,
          vy: 0.18,
          state: "tracking",
          targetIdx: 0,
          timer: 160,
          label: targets[0].label,
          conf: targets[0].baseConf,
          phase: 0
        },
        {
          x: targets[1].x + 40,
          y: targets[1].y - 30,
          bw: 120,
          bh: 95,
          vx: -0.22,
          vy: 0.25,
          state: "roaming",
          targetIdx: -1,
          timer: 80,
          label: "",
          conf: 0,
          phase: 1.8
        },
        {
          x: targets[2].x - 60,
          y: targets[2].y + 20,
          bw: 110,
          bh: 85,
          vx: 0.24,
          vy: -0.20,
          state: "roaming",
          targetIdx: -1,
          timer: 140,
          label: "",
          conf: 0,
          phase: 3.4
        }
      ];
    }

    function corner(x, y, len, sx, sy) {
      ctx.beginPath();
      ctx.moveTo(x + sx * len, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * len);
      ctx.stroke();
    }

    function drawBox(b, t) {
      var bw = b.bw, bh = b.bh;
      var x = b.x, y = b.y;

      var isLocked = b.state === "tracking" && b.label;

      if (isLocked) {
        // Active detection bounding box
        ctx.strokeStyle = C.boxStrong;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 0.5, y + 0.5, bw, bh);

        // Strong corner brackets
        ctx.strokeStyle = C.boxStrong;
        ctx.lineWidth = 2.2;
        var len = Math.min(16, Math.min(bw, bh) * 0.35);
        corner(x, y, len, 1, 1);
        corner(x + bw, y, len, -1, 1);
        corner(x, y + bh, len, 1, -1);
        corner(x + bw, y + bh, len, -1, -1);

        // Sweep scan beam inside the box
        var scanOffset = ((t * 0.0016) % 1);
        var scanY = y + bh * scanOffset;
        ctx.save();
        ctx.strokeStyle = C.isDark ? "rgba(255, 148, 88, 0.4)" : "rgba(168, 62, 24, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 2, scanY);
        ctx.lineTo(x + bw - 2, scanY);
        ctx.stroke();
        ctx.restore();

        // Confidence score badge: "cat 0.98", "person 0.96", etc.
        ctx.font = "500 11px 'JetBrains Mono', ui-monospace, monospace";
        var confVal = (b.conf + Math.sin(t * 0.003 + b.phase) * 0.008).toFixed(2);
        var text = b.label + " " + confVal;
        var tw = ctx.measureText(text).width;
        var ly = y > 24 ? y - 6 : y + bh + 15;

        ctx.fillStyle = C.labelBg;
        ctx.fillRect(x - 0.5, ly - 12, tw + 12, 16);
        ctx.strokeStyle = C.boxStrong;
        ctx.lineWidth = 0.8;
        ctx.strokeRect(x - 0.5, ly - 12, tw + 12, 16);

        ctx.fillStyle = C.label;
        ctx.fillText(text, x + 5, ly);
      } else {
        // Roaming / scanning reticle
        ctx.save();
        ctx.strokeStyle = C.box;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
        ctx.strokeRect(x + 0.5, y + 0.5, bw, bh);
        ctx.restore();

        // Corner reticles
        ctx.strokeStyle = C.box;
        ctx.lineWidth = 1.4;
        var rlen = 10;
        corner(x, y, rlen, 1, 1);
        corner(x + bw, y, rlen, -1, 1);
        corner(x, y + bh, rlen, 1, -1);
        corner(x + bw, y + bh, len, -1, -1);

        // Scanning hint
        ctx.font = "10px 'JetBrains Mono', ui-monospace, monospace";
        var scanText = "scanning…";
        var stw = ctx.measureText(scanText).width;
        var sly = y > 22 ? y - 5 : y + bh + 14;
        ctx.fillStyle = C.labelBg;
        ctx.fillRect(x, sly - 10, stw + 8, 14);
        ctx.fillStyle = C.isDark ? "rgba(245, 230, 210, 0.5)" : "rgba(60, 38, 24, 0.55)";
        ctx.fillText(scanText, x + 4, sly);
      }
    }

    function drawMouseBox() {
      if (!mouse.active) return;

      var canvasRect = canvas.getBoundingClientRect();
      var wordSeeEl = document.getElementById("wordSee");
      var wordReasonEl = document.getElementById("wordReason");

      var wordTargets = [];
      if (wordSeeEl) {
        var rS = wordSeeEl.getBoundingClientRect();
        wordTargets.push({
          label: "see",
          baseConf: 0.98,
          x: rS.left - canvasRect.left,
          y: rS.top - canvasRect.top,
          bw: rS.width,
          bh: rS.height,
          isH1Word: true
        });
      }
      if (wordReasonEl) {
        var rR = wordReasonEl.getBoundingClientRect();
        wordTargets.push({
          label: "reason",
          baseConf: 0.98,
          x: rR.left - canvasRect.left,
          y: rR.top - canvasRect.top,
          bw: rR.width,
          bh: rR.height,
          isH1Word: true
        });
      }

      // Check all targets + heading words
      var allTargets = targets.concat(wordTargets);
      var hoveredTarget = null;
      var minDist = Infinity;
      for (var i = 0; i < allTargets.length; i++) {
        var trg = allTargets[i];
        var pad = trg.isH1Word ? 14 : 22;
        if (mouse.x >= trg.x - pad && mouse.x <= trg.x + trg.bw + pad &&
            mouse.y >= trg.y - pad && mouse.y <= trg.y + trg.bh + pad) {
          var cx = trg.x + trg.bw / 2, cy = trg.y + trg.bh / 2;
          var d = Math.hypot(mouse.x - cx, mouse.y - cy);
          if (d < minDist) {
            minDist = d;
            hoveredTarget = trg;
          }
        }
      }

      ctx.save();
      if (hoveredTarget) {
        hoveredTarget.detectedByMouse = true;
        var hx = hoveredTarget.x - 10, hy = hoveredTarget.y - 10;
        var hw = hoveredTarget.bw + 20, hh = hoveredTarget.bh + 20;

        ctx.strokeStyle = C.cursor;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(hx + 0.5, hy + 0.5, hw, hh);

        var mlen = 14;
        corner(hx, hy, mlen, 1, 1);
        corner(hx + hw, hy, mlen, -1, 1);
        corner(hx, hy + hh, mlen, 1, -1);
        corner(hx + hw, hy + hh, mlen, -1, -1);

        // Scan beam
        var mscan = ((Date.now() * 0.002) % 1);
        ctx.strokeStyle = C.isDark ? "rgba(214, 160, 170, 0.4)" : "rgba(128, 58, 76, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hx + 2, hy + hh * mscan);
        ctx.lineTo(hx + hw - 2, hy + hh * mscan);
        ctx.stroke();

        ctx.font = "500 11px 'JetBrains Mono', ui-monospace, monospace";
        var mconf = (hoveredTarget.baseConf + 0.01).toFixed(2);
        var mtext = hoveredTarget.label + " " + mconf;
        var mtw = ctx.measureText(mtext).width;
        var mly = hy > 24 ? hy - 6 : hy + hh + 16;

        ctx.fillStyle = C.labelBg;
        ctx.fillRect(hx, mly - 12, mtw + 12, 16);
        ctx.strokeStyle = C.cursor;
        ctx.lineWidth = 0.8;
        ctx.strokeRect(hx, mly - 12, mtw + 12, 16);
        ctx.fillStyle = C.cursorLabel;
        ctx.fillText(mtext, hx + 5, mly);
      } else {
        var bw = 140, bh = 104;
        var mx = mouse.x - bw / 2, my = mouse.y - bh / 2;

        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = C.cursor;
        ctx.lineWidth = 1;
        ctx.strokeRect(mx + 0.5, my + 0.5, bw, bh);

        ctx.font = "10px 'JetBrains Mono', ui-monospace, monospace";
        var text = "cursor 0.99";
        var tw = ctx.measureText(text).width;
        ctx.fillStyle = C.labelBg;
        ctx.fillRect(mx, my + bh + 3, tw + 10, 15);
        ctx.fillStyle = C.cursorLabel;
        ctx.fillText(text, mx + 4, my + bh + 14);
      }
      ctx.restore();
    }

    function frame(t) {
      ctx.clearRect(0, 0, w, h);

      // Reset detection flags each frame
      for (var ti = 0; ti < targets.length; ti++) {
        targets[ti].detectedByBox = false;
        targets[ti].detectedByMouse = false;
      }

      // Feature lines
      for (var i = 0; i < points.length; i++) {
        var p = points[i];
        for (var j = i + 1; j < points.length; j++) {
          var q = points[j];
          var dx = p.x - q.x, dy = p.y - q.y;
          var d2 = dx * dx + dy * dy;
          if (d2 < 15600) {
            var a = (1 - d2 / 15600) * 0.16;
            ctx.strokeStyle = "rgba(" + C.line + ", " + a.toFixed(3) + ")";
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }
      }

      // Mouse attraction
      if (mouse.active) {
        for (var k = 0; k < points.length; k++) {
          var pt = points[k];
          var mdx = mouse.x - pt.x, mdy = mouse.y - pt.y;
          var md2 = mdx * mdx + mdy * mdy;
          if (md2 < 26000 && md2 > 1) {
            var f = (1 - md2 / 26000) * 0.012;
            pt.vx += mdx * f * 0.05;
            pt.vy += mdy * f * 0.05;
          }
        }
      }

      // Feature particles
      for (var m = 0; m < points.length; m++) {
        var s = points[m];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.995;
        s.vy *= 0.995;
        if (Math.abs(s.vx) < 0.02) s.vx += (Math.random() - 0.5) * 0.03;
        if (Math.abs(s.vy) < 0.02) s.vy += (Math.random() - 0.5) * 0.03;

        if (s.x < -10) s.x = w + 10;
        if (s.x > w + 10) s.x = -10;
        if (s.y < -10) s.y = h + 10;
        if (s.y > h + 10) s.y = -10;

        ctx.fillStyle = C.dot;
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }

      // Update detector boxes state machine
      for (var b = 0; b < boxes.length; b++) {
        var box = boxes[b];

        if (box.state === "tracking" && box.targetIdx >= 0 && box.targetIdx < targets.length) {
          var trg = targets[box.targetIdx];
          trg.detectedByBox = true;

          // Smoothly lock onto target bounds with padding
          var targetX = trg.x - 12;
          var targetY = trg.y - 12;
          var targetW = trg.bw + 24;
          var targetH = trg.bh + 24;

          box.x += (targetX - box.x) * 0.12;
          box.y += (targetY - box.y) * 0.12;
          box.bw += (targetW - box.bw) * 0.12;
          box.bh += (targetH - box.bh) * 0.12;

          box.timer--;
          if (box.timer <= 0) {
            // Unlock and resume roaming
            box.state = "roaming";
            box.targetIdx = -1;
            box.label = "";
            box.timer = 120 + Math.random() * 100;
            // Eject in random direction
            box.vx = (Math.random() - 0.5) * 0.6;
            box.vy = (Math.random() - 0.5) * 0.6;
          }
        } else {
          // Roaming state
          box.x += box.vx;
          box.y += box.vy;

          if (box.x < 10) { box.x = 10; box.vx *= -1; }
          if (box.x > w - box.bw - 10) { box.x = w - box.bw - 10; box.vx *= -1; }
          if (box.y < 10) { box.y = 10; box.vy *= -1; }
          if (box.y > h - box.bh - 10) { box.y = h - box.bh - 10; box.vy *= -1; }

          // Check for collision / overlap with any target
          for (var tIdx = 0; tIdx < targets.length; tIdx++) {
            var cand = targets[tIdx];
            var boxCenterX = box.x + box.bw / 2;
            var boxCenterY = box.y + box.bh / 2;
            var candCenterX = cand.x + cand.bw / 2;
            var candCenterY = cand.y + cand.bh / 2;
            var dist = Math.hypot(boxCenterX - candCenterX, boxCenterY - candCenterY);

            // If close enough or bounding boxes intersect
            if (dist < Math.max(cand.bw, cand.bh) * 0.85) {
              box.state = "tracking";
              box.targetIdx = tIdx;
              box.label = cand.label;
              box.conf = cand.baseConf;
              box.timer = 180 + Math.floor(Math.random() * 120); // hold lock for 3-5 seconds
              cand.detectedByBox = true;
              break;
            }
          }
        }
      }

      // First draw Mouse Box detection (which sets detectedByMouse)
      drawMouseBox();

      // Render Targets (Cats, Person, Car, Bird, Dog)
      for (var k = 0; k < targets.length; k++) {
        var tObj = targets[k];
        var isDet = tObj.detectedByBox || tObj.detectedByMouse;

        if (tObj.type === "person") {
          drawPerson(ctx, tObj.x, tObj.y, tObj.bw, tObj.bh, isDet, C.isDark, t);
        } else if (tObj.type === "cat_sitting") {
          drawCatSitting(ctx, tObj.x, tObj.y, tObj.bw, tObj.bh, isDet, C.isDark, t);
        } else if (tObj.type === "cat_walking") {
          drawCatWalking(ctx, tObj.x, tObj.y, tObj.bw, tObj.bh, isDet, C.isDark, t);
        } else if (tObj.type === "car") {
          drawCar(ctx, tObj.x, tObj.y, tObj.bw, tObj.bh, isDet, C.isDark, t);
        } else if (tObj.type === "bird") {
          drawBird(ctx, tObj.x, tObj.y, tObj.bw, tObj.bh, isDet, C.isDark, t);
        } else if (tObj.type === "dog") {
          drawDog(ctx, tObj.x, tObj.y, tObj.bw, tObj.bh, isDet, C.isDark, t);
        }
      }

      // Draw all bounding boxes
      for (var bi = 0; bi < boxes.length; bi++) {
        drawBox(boxes[bi], t);
      }

      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = null;
    }

    function onPointerMove(e) {
      if (e.pointerType === "touch") return;
      var r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse.active = true;
    }
    function onPointerEnd() {
      mouse.active = false;
    }

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerleave", onPointerEnd);
    canvas.addEventListener("pointercancel", onPointerEnd);

    var heroSec = document.querySelector(".hero");
    if (heroSec) {
      heroSec.addEventListener("pointermove", onPointerMove);
      heroSec.addEventListener("pointerleave", onPointerEnd);
      heroSec.addEventListener("pointercancel", onPointerEnd);
    }

    var resizeTimer;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 150);
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else start();
    });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) start(); else stop();
        });
      }, { threshold: 0.01 }).observe(canvas);
    }

    resize();
    start();
  })();

  /* ── 3. Scroll reveal, nav, progress ────────────────────── */
  (function scrollChrome() {
    var revealables = $$("[data-reveal]");

    if (!reduced && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.06 });
      revealables.forEach(function (el) { io.observe(el); });
    } else {
      revealables.forEach(function (el) { el.classList.add("is-in"); });
    }

    var nav = document.getElementById("nav");
    var bar = document.getElementById("progressBar");
    var links = $$(".nav-links a");
    var linkStrip = document.querySelector(".nav-links");
    var lastActive = null;
    var sections = links.map(function (a) {
      return document.getElementById(a.getAttribute("href").slice(1));
    }).filter(Boolean);

    var ticking = false;

    function onScroll() {
      var y = window.scrollY || window.pageYOffset;
      var docH = document.documentElement.scrollHeight - window.innerHeight;

      if (nav) nav.classList.toggle("is-scrolled", y > 12);
      if (bar) bar.style.width = (docH > 0 ? Math.min(100, (y / docH) * 100) : 0) + "%";

      var current = null;
      for (var i = 0; i < sections.length; i++) {
        if (sections[i].getBoundingClientRect().top <= 140) current = links[i];
      }
      links.forEach(function (a) {
        a.classList.toggle("is-active", a === current);
      });

      /* On phones the strip scrolls, so keep the active link in view. */
      if (current && current !== lastActive && linkStrip) {
        var box = linkStrip.getBoundingClientRect();
        var rect = current.getBoundingClientRect();
        if (rect.left < box.left + 4) {
          linkStrip.scrollLeft -= box.left + 4 - rect.left;
        } else if (rect.right > box.right - 18) {
          linkStrip.scrollLeft += rect.right - (box.right - 18);
        }
      }
      lastActive = current;
      ticking = false;
    }

    window.addEventListener("scroll", function () {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(onScroll);
      }
    }, { passive: true });

    onScroll();
  })();


  /* ── 4. Writing list ────────────────────────────────────── */
  (function writing() {
    var list = document.getElementById("postList");
    var search = document.getElementById("writingSearch");
    var empty = document.getElementById("postEmpty");
    var more = document.getElementById("showMore");
    var wchips = $$("[data-wfilter]");
    if (!list || !POSTS.length) return;

    if (search) search.placeholder = "Search " + POSTS.length + " posts…";

    var PREVIEW = 8;
    var state = { tag: "all", query: "", expanded: false };

    function render() {
      var q = state.query.trim().toLowerCase();
      var filtering = q.length > 0 || state.tag !== "all";

      var visible = POSTS.filter(function (post) {
        var tagOk = state.tag === "all" || post.tag === state.tag;
        var queryOk = !q || post.title.toLowerCase().indexOf(q) !== -1;
        return tagOk && queryOk;
      });

      var limit = filtering || state.expanded ? visible.length : PREVIEW;
      var slice = visible.slice(0, limit);

      list.innerHTML = "";

      slice.forEach(function (post) {
        var li = document.createElement("li");
        li.className = "post-row";

        var a = document.createElement("a");
        a.className = "post-link";
        a.href = post.url;
        /* Local posts stay in the tab; outbound links open a new one. */
        if (/^https?:/i.test(post.url)) {
          a.target = "_blank";
          a.rel = "noopener";
        }

        var date = document.createElement("span");
        date.className = "post-date";
        date.textContent = post.date;

        var title = document.createElement("span");
        title.className = "post-title";
        title.textContent = post.title;
        if (post.tag === "reflection") {
          var badge = document.createElement("span");
          badge.className = "post-badge";
          badge.textContent = "note to self";
          title.appendChild(badge);
        }

        var arrow = document.createElement("span");
        arrow.className = "post-arrow";
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "↗";

        a.appendChild(date);
        a.appendChild(title);
        a.appendChild(arrow);
        li.appendChild(a);
        list.appendChild(li);
      });

      if (empty) empty.hidden = visible.length !== 0;

      if (more) {
        more.hidden = filtering || state.expanded || visible.length <= PREVIEW;
        more.innerHTML = "Show all " + POSTS.length + " posts" +
          '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M4 6.5 8 10.5l4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      }
    }

    if (search) {
      var searchTimer;
      search.addEventListener("input", function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          state.query = search.value;
          state.expanded = false;
          render();
        }, 90);
      });
    }

    wchips.forEach(function (c) {
      c.setAttribute("aria-pressed", c.classList.contains("is-active") ? "true" : "false");
    });

    wchips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        state.tag = chip.getAttribute("data-wfilter");
        state.expanded = false;
        wchips.forEach(function (c) {
          c.classList.toggle("is-active", c === chip);
          c.setAttribute("aria-pressed", c === chip ? "true" : "false");
        });
        render();
      });
    });

    if (more) {
      more.addEventListener("click", function () {
        state.expanded = true;
        render();
      });
    }

    render();

    /* "/" focuses search, Escape leaves it */
    document.addEventListener("keydown", function (e) {
      var tag = (e.target && e.target.tagName) || "";
      var typing = tag === "INPUT" || tag === "TEXTAREA" || e.target.isContentEditable;

      if (e.key === "/" && !typing) {
        e.preventDefault();
        document.getElementById("writing").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
        if (search) setTimeout(function () { search.focus(); }, reduced ? 0 : 420);
      }
      if (e.key === "Escape" && document.activeElement === search) {
        search.value = "";
        state.query = "";
        render();
        search.blur();
      }
    });

    var hint = document.getElementById("searchHint");
    if (hint) {
      hint.addEventListener("click", function () {
        document.getElementById("writing").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
        if (search) setTimeout(function () { search.focus(); }, reduced ? 0 : 420);
      });
    }
  })();


  /* ── 5. Cursor spotlight on cards ───────────────────────── */
  (function spotlight() {
    if (reduced || !window.matchMedia("(hover: hover)").matches) return;
    var cards = $$(".card, .contact-tile, .notes-card");

    cards.forEach(function (card) {
      card.addEventListener("pointermove", function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty("--mx", (e.clientX - r.left) + "px");
        card.style.setProperty("--my", (e.clientY - r.top) + "px");
      });
    });
  })();

  /* ── 6. Hero brain map ──────────────────────────────────── */
  /* The graph is generated by tools/build-brain.mjs into
     brain/brain.js: notes are nodes, topics are the hubs, and
     edges are topic membership plus same-topic neighbours. */
  (function brainMap() {
    var canvas = document.getElementById("brainCanvas");
    var data = window.BRAIN;
    if (!canvas || !data || !data.nodes || !data.nodes.length) return;

    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var byId = {};
    var nodes = data.nodes.map(function (n) {
      var node = {
        id: n.id,
        label: n.label,
        kind: n.kind,
        url: n.url,
        degree: n.degree || 0,
        hub: n.kind === "topic",
        x: 0, y: 0, vx: 0, vy: 0, r: 0
      };
      byId[n.id] = node;
      return node;
    });

    var RADIUS = { topic: 8.5, project: 5.2, article: 4.4, post: 4.8 };
    var scale = 1;

    function sizeNodes() {
      nodes.forEach(function (n) {
        n.r = (RADIUS[n.kind] + Math.min(3.2, Math.sqrt(n.degree) * 0.75)) * scale;
      });
    }

    var links = data.links
      .map(function (l) { return { a: byId[l.source], b: byId[l.target], kind: l.kind }; })
      .filter(function (l) { return l.a && l.b; });

    var neighbors = {};
    links.forEach(function (l) {
      (neighbors[l.a.id] = neighbors[l.a.id] || []).push(l.b);
      (neighbors[l.b.id] = neighbors[l.b.id] || []).push(l.a);
    });

    var meta = document.getElementById("brainMeta");
    if (meta) {
      var hubs = nodes.filter(function (n) { return n.hub; }).length;
      meta.textContent = nodes.length - hubs + " notes · " + links.length + " links";
    }

    /* Canvas can't read CSS custom properties, so pull the palette out
       of the document and refresh it when the theme flips. */
    var colors = {};
    function palette() {
      var cs = getComputedStyle(document.documentElement);
      var get = function (name) { return cs.getPropertyValue(name).trim(); };
      colors = {
        line: get("--line-hi"),
        fg: get("--fg"),
        dim: get("--fg-faint"),
        panel: get("--panel"),
        topic: get("--violet"),
        post: get("--sky"),
        article: get("--amber"),
        project: get("--teal")
      };
    }

    var W = 0, H = 0, cx = 0, cy = 0;
    var MONO = '"JetBrains Mono", ui-monospace, monospace';
    var SANS = '"Satoshi", system-ui, sans-serif';
    var REST = { topic: 70, chain: 36, pair: 50 };

    function measure() {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = W / 2;
      cy = H / 2;

      /* The graph nodes and springs scale smoothly with the canvas. */
      scale = Math.min(1, Math.max(0.65, W / 310));
      sizeNodes();
    }

    /* Deterministic start: the map looks the same on every load. */
    function hash(str) {
      var h = 2166136261;
      for (var i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return (h >>> 0) / 4294967296;
    }

    function seed() {
      var topics = nodes.filter(function (n) { return n.hub; });
      var notes = nodes.filter(function (n) { return !n.hub; });
      var reach = Math.min(cx, cy);

      topics.forEach(function (n, i) {
        var angle = (i / topics.length) * Math.PI * 2 - Math.PI / 2;
        n.x = cx + Math.cos(angle) * reach * 0.44;
        n.y = cy + Math.sin(angle) * reach * 0.44;
        n.vx = n.vy = 0;
      });

      notes.forEach(function (n) {
        var angle = hash(n.id) * Math.PI * 2;
        var dist = reach * (0.6 + hash(n.id + "r") * 0.38);
        n.x = cx + Math.cos(angle) * dist;
        n.y = cy + Math.sin(angle) * dist;
        n.vx = n.vy = 0;
      });
    }

    var dragged = null;

    function tick() {
      var i, j, a, b;

      /* Repulsion. 44 nodes is small enough that the O(n²) pass is
         cheaper than any spatial structure would be. */
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        for (j = i + 1; j < nodes.length; j++) {
          b = nodes[j];
          var dx = b.x - a.x;
          var dy = b.y - a.y;
          var d2 = dx * dx + dy * dy;
          if (d2 === 0 || d2 > 32000) continue;
          var d = Math.sqrt(d2);
          var push = 760 / d2;
          var px = (dx / d) * push;
          var py = (dy / d) * push;
          a.vx -= px; a.vy -= py;
          b.vx += px; b.vy += py;
        }
      }

      links.forEach(function (l) {
        var dx = l.b.x - l.a.x;
        var dy = l.b.y - l.a.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        var pull = (d - (REST[l.kind] || 44) * scale) * 0.014;
        var px = (dx / d) * pull;
        var py = (dy / d) * pull;
        l.a.vx += px; l.a.vy += py;
        l.b.vx -= px; l.b.vy -= py;
      });

      nodes.forEach(function (n) {
        if (n === dragged) { n.vx = n.vy = 0; return; }
        n.vx += (cx - n.x) * 0.0045;
        n.vy += (cy - n.y) * 0.0045;
        n.vx *= 0.85;
        n.vy *= 0.85;
        n.x += n.vx;
        n.y += n.vy;

        var pad = n.r + 7;
        if (n.x < pad) { n.x = pad; n.vx *= -0.4; }
        if (n.x > W - pad) { n.x = W - pad; n.vx *= -0.4; }
        if (n.y < pad) { n.y = pad; n.vy *= -0.4; }
        if (n.y > H - pad) { n.y = H - pad; n.vy *= -0.4; }
      });
    }

    /* Little signals travelling along the edges — the part that makes
       a static graph read as a brain rather than a diagram. */
    var pulses = [];
    function pulse() {
      var l = links[Math.floor(Math.random() * links.length)];
      return {
        link: l,
        t: Math.random(),
        speed: 0.004 + Math.random() * 0.008,
        dir: Math.random() < 0.5 ? 1 : -1
      };
    }
    for (var k = 0; k < 5 && links.length; k++) pulses.push(pulse());

    function movePulses() {
      pulses.forEach(function (p) {
        p.t += p.speed * p.dir;
        if (p.t < 1 && p.t > 0) return;

        var at = p.dir > 0 ? p.link.b : p.link.a;
        var options = neighbors[at.id] || [];
        var next = p.link;

        if (options.length) {
          var to = options[Math.floor(Math.random() * options.length)];
          for (var i = 0; i < links.length; i++) {
            var l = links[i];
            if ((l.a === at && l.b === to) || (l.b === at && l.a === to)) { next = l; break; }
          }
        }

        p.dir = next.a === at ? 1 : -1;
        p.link = next;
        p.t = p.dir > 0 ? 0 : 1;
      });
    }

    var hovered = null;

    function nodeColor(n) {
      return colors[n.kind] || colors.post;
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);

      var focus = dragged || hovered;
      var active = null;
      if (focus) {
        active = {};
        active[focus.id] = true;
        (neighbors[focus.id] || []).forEach(function (n) { active[n.id] = true; });
      }

      links.forEach(function (l) {
        var lit = focus && (l.a === focus || l.b === focus);
        ctx.beginPath();
        ctx.moveTo(l.a.x, l.a.y);
        ctx.lineTo(l.b.x, l.b.y);
        if (lit) {
          ctx.strokeStyle = nodeColor(focus);
          ctx.globalAlpha = 0.75;
          ctx.lineWidth = 1.4;
        } else {
          ctx.strokeStyle = colors.line;
          ctx.globalAlpha = focus ? 0.18 : 1;
          ctx.lineWidth = l.kind === "topic" ? 1 : 0.7;
        }
        ctx.stroke();
      });
      ctx.globalAlpha = 1;

      if (!reduced) {
        pulses.forEach(function (p) {
          var x = p.link.a.x + (p.link.b.x - p.link.a.x) * p.t;
          var y = p.link.a.y + (p.link.b.y - p.link.a.y) * p.t;
          ctx.beginPath();
          ctx.arc(x, y, 1.5 * scale, 0, Math.PI * 2);
          ctx.fillStyle = colors.post;
          ctx.globalAlpha = 0.85;
          ctx.fill();
        });
        ctx.globalAlpha = 1;
      }

      nodes.forEach(function (n) {
        var on = !active || active[n.id];
        var color = nodeColor(n);

        if (n.hub) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r + 6, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.globalAlpha = on ? 0.1 : 0.02;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.globalAlpha = on ? 1 : 0.18;
        ctx.fill();

        if (n.hub) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r + 4.5, 0, Math.PI * 2);
          ctx.strokeStyle = color;
          ctx.globalAlpha = on ? 0.35 : 0.08;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      });
      ctx.globalAlpha = 1;

      /* Hubs stay labelled; everything else names itself on hover. */
      ctx.font = Math.max(8, 9.5 * scale) + "px " + MONO;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      nodes.forEach(function (n) {
        if (!n.hub) return;
        var x = Math.max(42, Math.min(W - 42, n.x));
        ctx.fillStyle = colors.dim;
        ctx.globalAlpha = active && !active[n.id] ? 0.22 : 0.9;
        ctx.fillText(n.label.toUpperCase(), x, n.y + n.r + 8);
      });
      ctx.globalAlpha = 1;

      if (hovered && !hovered.hub) {
        var text = hovered.label;
        if (text.length > 34) text = text.slice(0, 33) + "…";
        ctx.font = "11px " + SANS;
        var tw = ctx.measureText(text).width;
        var pad = 7;
        var bx = Math.max(4, Math.min(W - tw - pad * 2 - 4, hovered.x - tw / 2 - pad));
        var by = Math.max(4, hovered.y - hovered.r - 28);

        roundRect(bx, by, tw + pad * 2, 21, 6);
        ctx.fillStyle = colors.panel;
        ctx.globalAlpha = 0.96;
        ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = nodeColor(hovered);
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.fg;
        ctx.textAlign = "left";
        ctx.fillText(text, bx + pad, by + 5.5);
        ctx.textAlign = "center";
      }
    }

    /* Fingers need a much larger target than a cursor. */
    var HIT_PAD = window.matchMedia && window.matchMedia("(pointer: coarse)").matches ? 16 : 9;

    function nodeAt(x, y) {
      var best = null;
      var bestD = Infinity;
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        var d = Math.sqrt((n.x - x) * (n.x - x) + (n.y - y) * (n.y - y));
        if (d <= n.r + HIT_PAD && d < bestD) { best = n; bestD = d; }
      }
      return best;
    }

    function local(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    var moved = 0;
    var settle = 0;
    var running = true;
    var raf = 0;

    canvas.addEventListener("pointermove", function (e) {
      var p = local(e);

      if (dragged) {
        moved += Math.abs(p.x - dragged.x) + Math.abs(p.y - dragged.y);
        dragged.x = p.x;
        dragged.y = p.y;
        dragged.vx = dragged.vy = 0;
        draw();
        return;
      }

      var hit = nodeAt(p.x, p.y);
      if (hit !== hovered) {
        hovered = hit;
        canvas.style.cursor = hit ? (hit.url ? "pointer" : "grab") : "default";
        draw();
      }
    });

    canvas.addEventListener("pointerdown", function (e) {
      var p = local(e);
      var hit = nodeAt(p.x, p.y);
      if (!hit) return;
      dragged = hit;
      moved = 0;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
      settle = 80;
    });

    function release(e) {
      if (!dragged) return;

      if (moved < 6 && dragged.url) {
        if (/^https?:/i.test(dragged.url)) {
          window.open(dragged.url, "_blank", "noopener");
        } else {
          window.location.href = dragged.url;
        }
      }

      dragged = null;
      canvas.style.cursor = hovered ? (hovered.url ? "pointer" : "grab") : "default";
      draw();
      if (e && e.pointerId != null && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    }

    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", function (e) {
      moved = 999;
      release(e);
    });

    /* Reheat after a drag so the graph relaxes back around its hubs. */
    function frame() {
      raf = 0;
      if (!running || document.hidden) return;
      if (settle > 0) { tick(); settle--; }
      movePulses();
      draw();
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (reduced || !running || document.hidden) return;
      /* Draw once now: a resize clears the backing store, and leaving
         the repaint to the next animation frame means a late reflow
         can leave a visible-but-blank graph. */
      draw();
      if (!raf) raf = requestAnimationFrame(frame);
    }

    function stop() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        running = entries[0].isIntersecting;
        if (running) start(); else stop();
      }, { threshold: 0.1 }).observe(canvas);
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else start();
    });

    document.addEventListener("themechange", function () {
      palette();
      draw();
    });

    measure();
    palette();
    seed();

    /* Settle synchronously so the first paint is already a map,
       not a cloud of nodes mid-explosion. */
    for (var warm = 0; warm < 420; warm++) tick();
    draw();

    if (!reduced) {
      settle = 90;
      start();
    }

    var resizeTimer;
    if ("ResizeObserver" in window) {
      new ResizeObserver(function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          var oldW = W;
          var oldH = H;
          measure();
          if (oldW && oldH) {
            nodes.forEach(function (n) {
              n.x *= W / oldW;
              n.y *= H / oldH;
            });
          }
          settle = 140;
          draw();
          start();
        }, 120);
      }).observe(canvas);
    }
  })();

  /* ── 7. Footer year ─────────────────────────────────────── */
  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  /* ── 8. Code block copy buttons ─────────────────────────── */
  document.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest(".code-copy") : null;
    if (!btn) return;
    var block = btn.closest(".code-block");
    var code = block && block.querySelector("pre code");
    if (!code) return;
    var text = code.textContent || "";
    var finish = function () {
      btn.textContent = "Copied";
      btn.classList.add("is-copied");
      clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(function () {
        btn.textContent = "Copy";
        btn.classList.remove("is-copied");
      }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(finish, function () {});
    }
  });
})();
