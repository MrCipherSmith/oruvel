// Package entry point: the public API of the audio package and nothing else.
export { createVoiceQueue } from "./voiceQueue";
export type {
  VoiceDropReason, VoiceNow, VoiceOutput, VoicePlace, VoiceQueue, VoiceQueueOptions, VoiceQueueTunables, VoiceRank, VoiceRequest, VoiceSound,
  VoiceSoundState,
} from "./voiceQueue";
export { browserVoiceOptions, busGain, createWebVoiceOutput } from "./voiceOutput";
export type { AudioContextLike, BufferSourceLike, GainNodeLike, GainParamLike, WebVoiceOptions, WebVoiceOutput, WebVoiceStats } from "./voiceOutput";
export { createMusicPlayer } from "./musicPlayer";
export type { MusicChoice, MusicFacts, MusicPiece, MusicPlayer, MusicPlayerOptions, MusicPlayerTunables } from "./musicPlayer";
export { createWebMusicOutput } from "./musicOutput";
export type { MusicContextLike, MusicOutput, MusicRequest, MusicSound, MusicSoundState, MusicSourceLike, WebMusicOptions, WebMusicOutput } from "./musicOutput";
