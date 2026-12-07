"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Room 04 · The photobooth. Four shots from the camera (or up to four uploads),
 * each stamped with a sticker theme, composed into one strip to download.
 */

type Theme = "beans" | "crack" | "mug";
const THEMES: { id: Theme; label: string }[] = [
  { id: "beans", label: "BEAN SHOWER" },
  { id: "crack", label: "FIRST CRACK!" },
  { id: "mug", label: "MY MUG" },
];

/** Where the bean stickers sit on a 640×480 frame. */
const BEAN_SPOTS: [number, number][] = [
  [40, 40],
  [600, 60],
  [70, 430],
  [590, 420],
  [320, 30],
  [30, 240],
  [610, 250],
];

const FRAME_W = 640;
const FRAME_H = 480;
const SHOTS = 4;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.src = src;
  });
}

/** A coffee bean drawn on a canvas. */
function drawBean(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, angle: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = "#4a2716";
  ctx.beginPath();
  ctx.ellipse(0, 0, 14 * scale, 20 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#c69a66";
  ctx.lineWidth = 3 * scale;
  ctx.beginPath();
  ctx.moveTo(-2 * scale, -16 * scale);
  ctx.bezierCurveTo(-7 * scale, -5 * scale, 5 * scale, 5 * scale, 0, 16 * scale);
  ctx.stroke();
  ctx.restore();
}

export default function Photobooth({ drink, mugColor }: { drink: string | null; mugColor: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [mode, setMode] = useState<"idle" | "live" | "shooting" | "done">("idle");
  const [theme, setTheme] = useState<Theme>("beans");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [shots, setShots] = useState<string[]>([]);
  const [strip, setStrip] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const caption = drink ?? "Morning coffee";

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };
  useEffect(() => stopCamera, []);

  const openCamera = async () => {
    setNote(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 1280, height: 960 } });
      streamRef.current = stream;
      setMode("live");
      // The <video> mounts on the next render.
      requestAnimationFrame(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      });
    } catch {
      setNote("The camera isn’t available here. Upload up to four photos instead.");
    }
  };

  /** One 640×480 frame: the photo, cover-cropped and tinted, plus the theme's stickers. */
  const composeFrame = (source: CanvasImageSource, w: number, h: number, index: number, mirror: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = FRAME_W;
    canvas.height = FRAME_H;
    const ctx = canvas.getContext("2d")!;
    const scale = Math.max(FRAME_W / w, FRAME_H / h);
    const dw = w * scale;
    const dh = h * scale;
    ctx.save();
    if (mirror) {
      ctx.translate(FRAME_W, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, (FRAME_W - dw) / 2, (FRAME_H - dh) / 2, dw, dh);
    ctx.restore();
    ctx.fillStyle = "rgba(110, 31, 47, 0.12)";
    ctx.fillRect(0, 0, FRAME_W, FRAME_H);

    if (theme === "beans") {
      BEAN_SPOTS.forEach(([x, y], i) => drawBean(ctx, x, y, 1.2 + ((i + index) % 3) * 0.3, i * 1.3 + index));
    }

    if (theme === "crack") {
      ctx.save();
      ctx.translate(470, 90);
      ctx.rotate(-0.15);
      ctx.font = '700 64px "Familjen Grotesk", sans-serif';
      ctx.lineWidth = 10;
      ctx.strokeStyle = "#2A0A12";
      ctx.strokeText("CRACK!", -140, 20);
      ctx.fillStyle = "#BCDDC4";
      ctx.fillText("CRACK!", -140, 20);
      ctx.restore();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = "#d9b98a";
        ctx.beginPath();
        ctx.ellipse(470 + Math.cos(a) * 120, 90 + Math.sin(a) * 60, 9, 4, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (theme === "mug") {
      ctx.save();
      ctx.translate(520, 360);
      ctx.fillStyle = mugColor;
      ctx.beginPath();
      ctx.roundRect(-60, -50, 110, 110, [6, 6, 30, 30]);
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = mugColor;
      ctx.beginPath();
      ctx.arc(56, 4, 26, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = "#3a1b0e";
      ctx.beginPath();
      ctx.ellipse(-5, -50, 55, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      drawBean(ctx, -5, 8, 1, -0.5);
      ctx.restore();
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillStyle = "#F6EFE4";
      ctx.strokeStyle = "#2A0A12";
      ctx.lineWidth = 6;
      const label = caption.toUpperCase();
      ctx.strokeText(label, 30, 455);
      ctx.fillText(label, 30, 455);
    }
    return canvas.toDataURL("image/jpeg", 0.9);
  };

  /** 3-2-1, flash, four times. */
  const shoot = async () => {
    const video = videoRef.current;
    if (!video) return;
    setMode("shooting");
    const taken: string[] = [];
    for (let i = 0; i < SHOTS; i++) {
      for (let n = 3; n > 0; n--) {
        setCountdown(n);
        await sleep(650);
      }
      setCountdown(null);
      setFlash(true);
      taken.push(composeFrame(video, video.videoWidth, video.videoHeight, i, true));
      setShots([...taken]);
      await sleep(220);
      setFlash(false);
      await sleep(350);
    }
    stopCamera();
    composeStrip(taken);
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const images = await Promise.all(Array.from(files).slice(0, SHOTS).map((f) => loadImage(URL.createObjectURL(f))));
    // Fewer than four photos repeat to fill the strip.
    const frames = Array.from({ length: SHOTS }, (_, i) => {
      const img = images[i % images.length];
      return composeFrame(img, img.naturalWidth, img.naturalHeight, i, false);
    });
    setShots(frames);
    composeStrip(frames);
  };

  /** The strip: burgundy card, wordmark, the frames, drink name and date. */
  const composeStrip = async (frames: string[]) => {
    const HEADER = 150;
    const ROW = 516;
    const FOOTER = 150;
    const W = 712;
    const H = HEADER + ROW * frames.length + FOOTER;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#6E1F2F";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#BCDDC4";
    ctx.font = '700 76px "Familjen Grotesk", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("FIRST CRACK", W / 2, 98);
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillStyle = "rgba(246,239,228,0.75)";
    ctx.fillText("A MUSEUM OF THE BEAN · PHOTOBOOTH", W / 2, 130);

    const images = await Promise.all(frames.map(loadImage));
    images.forEach((img, i) => {
      const y = HEADER + i * ROW;
      ctx.fillStyle = "#F6EFE4";
      ctx.fillRect(28, y - 8, 656, 496);
      ctx.drawImage(img, 36, y, FRAME_W, FRAME_H);
    });

    const footY = H - FOOTER + 40;
    ctx.fillStyle = "#F6EFE4";
    ctx.font = '700 34px "Familjen Grotesk", sans-serif';
    ctx.fillText(caption, W / 2, footY + 20);
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillStyle = "rgba(246,239,228,0.7)";
    const date = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
    ctx.fillText(`${date} · BREWED BY ME`, W / 2, footY + 56);
    drawBean(ctx, 66, footY + 30, 1.6, -0.5);
    drawBean(ctx, 646, footY + 30, 1.6, 0.6);
    setStrip(canvas.toDataURL("image/jpeg", 0.92));
    setMode("done");
  };

  // Inside an iframe (like the Claude preview) the camera and downloads are blocked.
  const framed = typeof window !== "undefined" && window.self !== window.top;

  return (
    <section id="booth" className="booth">
      <header className="booth__head">
        <div className="mono">ROOM 04 · THE PHOTOBOOTH</div>
        <h2 className="title">
          Say <em>“espresso”.</em>
        </h2>
        <p className="serif">
          Four shots, one strip. {drink ? `Your ${drink.toLowerCase()} is in the frame.` : "Brew something first and it’ll be in the frame."}
        </p>
      </header>

      <div className="booth__themes">
        {THEMES.map((t) => (
          <button key={t.id} className={"chip mono" + (theme === t.id ? " is-on" : "")} onClick={() => setTheme(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="booth__stage">
        {mode === "done" && strip ? (
          <div className="booth__result">
            <img src={strip} alt="Your First Crack photobooth strip" className="booth__strip" />
            <div className="booth__actions">
              <a className="btn btn--primary mono" href={strip} download="first-crack-photobooth.jpg">
                DOWNLOAD STRIP ↓
              </a>
              <button
                className="btn mono"
                onClick={() => {
                  stopCamera();
                  setShots([]);
                  setStrip(null);
                  setMode("idle");
                  setNote(null);
                }}
              >
                RETAKE
              </button>
            </div>
            {framed && <p className="mono booth__note">DOWNLOADS ARE BLOCKED IN THIS PREVIEW · THEY WORK ON THE LIVE SITE</p>}
          </div>
        ) : (
          <div className="booth__cabin">
            <div className="booth__screen">
              {mode === "idle" ? (
                <div className="booth__placeholder">
                  <span className="serif">Step into the booth.</span>
                </div>
              ) : (
                <video ref={videoRef} className="booth__video" playsInline muted />
              )}

              {/* Live preview of the sticker theme */}
              <svg className={"booth__overlay theme-" + theme} viewBox="0 0 640 480" aria-hidden>
                {theme === "beans" &&
                  BEAN_SPOTS.map(([x, y], i) => (
                    <g key={i} transform={`translate(${x} ${y}) rotate(${i * 75})`}>
                      <ellipse rx="16" ry="23" fill="#4a2716" />
                      <path d="M-2 -18 C-8 -6 6 6 0 18" stroke="#c69a66" strokeWidth="3" fill="none" />
                    </g>
                  ))}
                {theme === "crack" && (
                  <text x="330" y="110" className="booth__crack" transform="rotate(-8 470 90)">
                    CRACK!
                  </text>
                )}
                {theme === "mug" && (
                  <g transform="translate(520 360)">
                    <rect x="-60" y="-50" width="110" height="110" rx="20" fill={mugColor} />
                    <path d="M50 -22 a26 26 0 0 1 0 52" stroke={mugColor} strokeWidth="14" fill="none" />
                    <ellipse cx="-5" cy="-50" rx="55" ry="12" fill="#3a1b0e" />
                  </g>
                )}
              </svg>

              {countdown !== null && <div className="booth__count display">{countdown}</div>}
              {flash && <div className="booth__flash" />}
              <div className="booth__film">
                {Array.from({ length: SHOTS }, (_, i) => (
                  <span key={i} className={shots[i] ? "is-taken" : ""} style={shots[i] ? { backgroundImage: `url(${shots[i]})` } : undefined} />
                ))}
              </div>
            </div>

            <div className="booth__controls">
              {mode === "idle" && (
                <>
                  <button className="btn btn--primary mono" onClick={openCamera}>
                    OPEN CAMERA
                  </button>
                  <label className="btn mono booth__upload">
                    UPLOAD PHOTOS
                    <input type="file" accept="image/*" multiple onChange={(e) => upload(e.target.files)} />
                  </label>
                </>
              )}
              {mode === "live" && (
                <button className="booth__shutter" onClick={shoot} aria-label="Take four photos">
                  <span />
                </button>
              )}
              {mode === "shooting" && (
                <span className="mono">
                  SMILE · {shots.length} / {SHOTS}
                </span>
              )}
            </div>
            {note && <p className="mono booth__note">{note}</p>}
          </div>
        )}
      </div>
    </section>
  );
}
