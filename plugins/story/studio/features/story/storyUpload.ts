/**
 * "Upload a video…" in the scene inspector: the file goes through the app's
 * own upload path (`importBlob`: PUT to the upload staging route, then the
 * `asset.import` command, as the canvas and the asset library upload), the
 * asset is shown as a new video item on the canvas (`canvas.show` through
 * upstream's `showNewAssetItem`), and the caller binds the scene to it.
 */
import { creationClient, showNewAssetItem } from "./host.ts";

/** Cancelled after the server had registered the asset: it stays in the project's assets, not on the canvas. */
export class UploadKept extends Error {
  constructor(readonly assetName: string) {
    super(assetName);
  }
}

/**
 * Cancelling stops the byte upload (the client deletes the staged file). The
 * registration and the canvas command cannot be taken back half-way: a cancel
 * that lands after registration ends in `UploadKept`; one that lands after the
 * item was placed resolves normally and the caller sees its signal aborted.
 */
export async function uploadVideoItem(projectId: string, file: File, signal: AbortSignal): Promise<{ item: string; title: string }> {
  const client = creationClient(projectId);
  const reference = await client.importBlob(file, file.name, "video");
  const asset = client.snapshot.assets.find((candidate) => candidate.id === reference.assetId);
  if (!asset) throw new Error(file.name);
  if (signal.aborted) throw new UploadKept(asset.name);
  const item = showNewAssetItem(asset);
  return { item, title: asset.name };
}

const LONGEST = 2048;

/** The part of a picture that has the story's shape, as a file: the middle, a little higher up because that is where heads are. */
async function inShape(file: File, aspect: "9:16" | "16:9"): Promise<File> {
  const picture = await createImageBitmap(file);
  try {
    const ratio = aspect === "16:9" ? 16 / 9 : 9 / 16;
    const width = Math.min(picture.width, picture.height * ratio);
    const height = width / ratio;
    if (Math.abs(picture.width - width) < 2 && Math.abs(picture.height - height) < 2 && Math.max(picture.width, picture.height) <= LONGEST)
      return file;
    const scale = Math.min(1, LONGEST / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas
      .getContext("2d")!
      .drawImage(picture, (picture.width - width) / 2, (picture.height - height) * 0.35, width, height, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob) throw new Error(file.name);
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } finally {
    picture.close();
  }
}

/** A picture from this computer onto the canvas, cut to the shape of the story. Resolves with its item. */
export async function uploadPictureItem(projectId: string, file: File, aspect: "9:16" | "16:9", signal: AbortSignal): Promise<string> {
  const client = creationClient(projectId);
  const shaped = await inShape(file, aspect);
  const reference = await client.importBlob(shaped, shaped.name, "image");
  const asset = client.snapshot.assets.find((candidate) => candidate.id === reference.assetId);
  if (!asset) throw new Error(file.name);
  if (signal.aborted) throw new UploadKept(asset.name);
  return showNewAssetItem(asset);
}

/** A sound from this computer onto the canvas. Resolves with its item. */
export async function uploadSoundItem(projectId: string, file: File, signal: AbortSignal): Promise<string> {
  const client = creationClient(projectId);
  const reference = await client.importBlob(file, file.name, "audio");
  const asset = client.snapshot.assets.find((candidate) => candidate.id === reference.assetId);
  if (!asset) throw new Error(file.name);
  if (signal.aborted) throw new UploadKept(asset.name);
  return showNewAssetItem(asset);
}
