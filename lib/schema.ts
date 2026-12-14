import { z } from "zod";

/** "MM:SS" or "H:MM:SS" -> seconds */
export const toSeconds = (stamp: string): number => {
  const parts = stamp.trim().split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  return parts.reduce((total, n) => total * 60 + n, 0);
};

const segmentSchema = z.object({
  time: z.string(),
  speech: z.string(),
  onScreen: z.string().default(""),
  english: z.string(),
  detail: z.string().default(""),
});

export const summarySchema = z.object({
  title: z.string(),
  sourceLanguage: z.enum(["Spanish", "French", "English", "Other"]),
  summary: z.string(),
  segments: z.array(segmentSchema).min(1),
});

export type VideoSummary = z.infer<typeof summarySchema>;
export type Segment = VideoSummary["segments"][number] & { start: number };

export const withSeconds = (s: VideoSummary): VideoSummary & { segments: Segment[] } => ({
  ...s,
  segments: s.segments.map((seg) => ({ ...seg, start: toSeconds(seg.time) })),
});
export type TimedSummary = Omit<VideoSummary, "segments"> & { segments: Segment[] };