/**
 * apps/backend/src/models/Chunk.ts
 *
 * Full-text copy of every ingested chunk. Pinecone holds the vectors (with
 * text truncated to fit its metadata limit); MongoDB holds the complete text,
 * which retrieval uses to hand full chunks to the LLM and deletion uses to
 * find the exact vector IDs of a file.
 */

import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IChunk extends Document {
  userId: string;
  fileName: string;
  subject: string;
  chunkIndex: number;
  vectorId: string;
  text: string;
  page?: number;
  conceptTags: string[];
}

const ChunkSchema = new Schema<IChunk>(
  {
    userId: { type: String, required: true },
    fileName: { type: String, required: true },
    subject: { type: String, default: "general", lowercase: true, trim: true },
    chunkIndex: { type: Number, required: true },
    vectorId: { type: String, required: true },
    text: { type: String, required: true },
    page: { type: Number },
    conceptTags: { type: [String], default: [] },
  },
  { timestamps: true, versionKey: false }
);

ChunkSchema.index({ userId: 1, fileName: 1, chunkIndex: 1 }, { unique: true });
ChunkSchema.index({ userId: 1, vectorId: 1 });

export const Chunk: Model<IChunk> =
  mongoose.models["Chunk"] ?? mongoose.model<IChunk>("Chunk", ChunkSchema);
