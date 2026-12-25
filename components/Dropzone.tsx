"use client";

import { useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Picture } from "@/lib/qr";
import { Icon } from "./Icon";

const fileSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;

type FileState = {
  name: string;
  type: string;
  info: string;
  thumb?: string;
  status: "loading" | "ready" | "error";
};

let nextId = 1;

/** Reads the file into an image. SVGs without a size of their own get one. */
async function readPicture(url: string): Promise<Picture> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return {
    id: nextId++,
    source: image,
    width: image.naturalWidth || 1024,
    height: image.naturalHeight || 1024,
  };
}

export type DropzoneHandle = { load: (file: File | undefined) => void };

type Props = {
  onPicture: (picture: Picture | null) => void;
  /** Lets the preview hand over files dropped on it. */
  ref?: Ref<DropzoneHandle>;
};

export function Dropzone({ onPicture, ref }: Props) {
  const [file, setFile] = useState<FileState | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const url = useRef<string | null>(null);
  const job = useRef(0);

  const clear = () => {
    job.current++;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
    input.current!.value = "";
  };

  const load = async (picked: File | undefined) => {
    if (!picked) return;
    clear();
    const id = job.current;
    const base = {
      name: picked.name,
      type: (picked.name.split(".").pop() || "img").slice(0, 4),
    };
    setFile({ ...base, info: "Reading…", status: "loading" });
    const started = performance.now();
    const thumb = URL.createObjectURL(picked);
    url.current = thumb;
    try {
      const picture = await readPicture(thumb);
      if (id !== job.current) return;
      onPicture(picture);
      setFile({ ...base, info: "Reading…", thumb, status: "loading" });
      // Let the progress bar finish rather than flash past.
      await new Promise((done) => setTimeout(done, 700 - (performance.now() - started)));
      if (id !== job.current) return;
      const info = `${fileSize(picked.size)} · ${picture.width}×${picture.height}`;
      setFile({ ...base, info, thumb, status: "ready" });
    } catch {
      if (id !== job.current) return;
      onPicture(null);
      setFile({ ...base, info: "This image can’t be opened", status: "error" });
    }
  };

  useImperativeHandle(ref, () => ({ load }));

  const state = file ? `has-file ${file.status}` : "";
  return (
    <div
      className={`drop ${state} ${over ? "drag" : ""}`}
      onDragEnter={() => setOver(true)}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        load(e.dataTransfer.files[0]);
      }}
    >
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg"
        aria-label={file ? "Replace image" : "Add an image"}
        onChange={(e) => load(e.target.files?.[0])}
      />
      <div className="drop-idle" aria-hidden="true">
        <span className="drop-icon"><Icon name="upload" /></span>
        <strong className="roll">
          <span>Drag an image here</span>
          <span>Drop it</span>
        </strong>
        <span className="muted">or click to browse · PNG, JPG, SVG…</span>
      </div>
      <div className="drop-file" aria-live="polite">
        {file && (
          <>
            <span className="thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {file.thumb && <img src={file.thumb} alt="" />}
              <b className="mono">{file.type}</b>
            </span>
            <span className="file-meta">
              <strong>{file.name}</strong>
              <span className="file-info">{file.info}</span>
              <span className="progress"><i /></span>
            </span>
            <button
              type="button"
              className="remove"
              aria-label="Remove image"
              onClick={() => {
                clear();
                setFile(null);
                onPicture(null);
              }}
            >
              <Icon name="close" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
