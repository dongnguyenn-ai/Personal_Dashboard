'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Leaf,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import {
  AMBIENT_SOUNDS,
  AmbientAudioEngine,
  type AmbientSoundId,
} from '@/lib/audio/ambient-engine';
import { parseMeditationEmbedUrl } from '@/lib/domain/media-embeds';
import { cn, isSafeHttpUrl } from '@/lib/utils';

export default function MeditationPage() {
  const { meditationTracks, addMeditationTrack, deleteMeditationTrack, saveEvent, pushToast } =
    useAppData();

  const [minutesPreset, setMinutesPreset] = useState(10);
  const [secondsLeft, setSecondsLeft] = useState(10 * 60);
  const [running, setRunning] = useState(false);
  const startedAtRef = useRef<string | null>(null);

  const engineRef = useRef<AmbientAudioEngine | null>(null);
  const [volumes, setVolumes] = useState<Record<AmbientSoundId, number>>({
    white_noise: 0,
    rain: 0,
    ocean: 0,
    warm_drone: 0,
  });

  const [newTrackTitle, setNewTrackTitle] = useState('');
  const [newTrackUrl, setNewTrackUrl] = useState('');
  const [activeTrackId, setActiveTrackId] = useState<string>(meditationTracks[0]?.id ?? '');

  useEffect(() => {
    engineRef.current = new AmbientAudioEngine();
    return () => {
      engineRef.current?.stopAll();
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          const endIso = new Date().toISOString();
          const startIso =
            startedAtRef.current ?? new Date(Date.now() - minutesPreset * 60_000).toISOString();
          startedAtRef.current = null;
          saveEvent({
            title: `Tập thiền (${minutesPreset} phút)`,
            event_type: 'meditation',
            start_at: startIso,
            end_at: endIso,
            journal_note: 'Hoàn thành buổi tập thiền từ trang Tập thiền.',
            cost_amount: 0,
          });
          pushToast('Hoàn thành buổi tập thiền! Đã tự động ghi vào Lịch trung tâm.', 'success');
          return minutesPreset * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, minutesPreset, saveEvent, pushToast]);

  const handleVolumeChange = (id: AmbientSoundId, value: number) => {
    setVolumes((prev) => ({ ...prev, [id]: value }));
    engineRef.current?.setVolume(id, value);
  };

  const muteAll = () => {
    setVolumes({ white_noise: 0, rain: 0, ocean: 0, warm_drone: 0 });
    engineRef.current?.stopAll();
  };

  const selectMinutes = (m: number) => {
    setRunning(false);
    startedAtRef.current = null;
    setMinutesPreset(m);
    setSecondsLeft(m * 60);
  };

  const toggleRun = () => {
    if (!running && !startedAtRef.current) {
      startedAtRef.current = new Date().toISOString();
    }
    setRunning((v) => !v);
  };

  const handleAddTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTrackUrl.trim() || !isSafeHttpUrl(newTrackUrl.trim())) {
      pushToast('Hãy dán đường dẫn YouTube, YouTube Music hoặc Spotify hợp lệ.', 'error');
      return;
    }
    const parsed = parseMeditationEmbedUrl(newTrackUrl.trim());
    const created = addMeditationTrack({
      title: newTrackTitle.trim() || `Bản nhạc thiền (${parsed.platform})`,
      platform: parsed.platform,
      url: newTrackUrl.trim(),
    });
    setActiveTrackId(created.id);
    setNewTrackTitle('');
    setNewTrackUrl('');
    pushToast('Đã thêm bản nhạc thiền vào danh sách yêu thích.', 'success');
  };

  const activeTrack = useMemo(
    () => meditationTracks.find((t) => t.id === activeTrackId) ?? meditationTracks[0] ?? null,
    [meditationTracks, activeTrackId]
  );

  const activeEmbed = useMemo(
    () => (activeTrack ? parseMeditationEmbedUrl(activeTrack.url) : null),
    [activeTrack]
  );

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="min-h-[calc(100vh-3rem)] bg-gradient-to-b from-[#edf5f1] via-[#f4f7f5] to-[#f8f8f5] px-4 py-6 dark:from-[#0d1915] dark:via-[#111e1a] dark:to-[#121514] sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2f6f5e]/15 text-[#2f6f5e] dark:bg-emerald-500/20 dark:text-emerald-300">
            <Leaf className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[#1c352d] dark:text-emerald-100">
              Không gian tập thiền
            </h1>
            <p className="text-xs text-[#4a695f] dark:text-emerald-200/70">
              Tối giản, thư thái — âm thanh thiên nhiên ngoại tuyến & nhạc YouTube / Spotify
            </p>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
          {/* Vòng nhịp thở & Bộ đếm giờ thiền */}
          <div className="flex flex-col items-center justify-center rounded-3xl border border-emerald-200/70 bg-white/75 p-8 shadow-xs backdrop-blur dark:border-emerald-900/60 dark:bg-[#13221d]/80">
            <div className="relative flex h-56 w-56 items-center justify-center">
              <div
                className={cn(
                  'absolute inset-4 rounded-full bg-gradient-to-br from-emerald-300/45 via-teal-200/35 to-emerald-100/20 dark:from-emerald-600/30 dark:to-teal-800/20',
                  running && 'animate-breathe'
                )}
              />
              <div className="relative flex h-36 w-36 flex-col items-center justify-center rounded-full border border-emerald-300/70 bg-white/90 shadow-inner dark:border-emerald-700 dark:bg-[#0f1d18]">
                <span className="text-3xl font-semibold tabular-nums text-[#1c352d] dark:text-emerald-100">
                  {mm}:{ss}
                </span>
                <span className="mt-1 text-[11px] text-[#4a695f] dark:text-emerald-300/80">
                  {running ? 'Hít vào · Giữ · Thở ra' : 'Sẵn sàng'}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {[5, 10, 15, 20].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => selectMinutes(m)}
                  className={cn(
                    'rounded-full border px-3.5 py-1 text-xs transition',
                    minutesPreset === m
                      ? 'border-[#2f6f5e] bg-[#2f6f5e] text-white'
                      : 'border-emerald-200 text-[#2c4f44] hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-200 dark:hover:bg-emerald-950'
                  )}
                >
                  {m} phút
                </button>
              ))}
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={toggleRun}
                className="inline-flex items-center gap-2 rounded-full bg-[#2f6f5e] px-7 py-2.5 text-sm font-medium text-white shadow-sm hover:opacity-90"
              >
                {running ? (
                  <>
                    <Pause className="h-4 w-4" /> Tạm dừng
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" /> Bắt đầu thiền
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => selectMinutes(minutesPreset)}
                className="rounded-full border border-emerald-200 p-2.5 text-[#2c4f44] hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-200"
                aria-label="Đặt lại"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Bộ trộn âm thanh thiên nhiên & Nhạc nhúng */}
          <div className="space-y-4">
            <div className="rounded-3xl border border-emerald-200/70 bg-white/75 p-5 backdrop-blur dark:border-emerald-900/60 dark:bg-[#13221d]/80">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1c352d] dark:text-emerald-100">
                  <Volume2 className="h-4 w-4 text-[#2f6f5e]" /> Âm thanh thiên nhiên (chạy ngoại tuyến)
                </h2>
                <button
                  type="button"
                  onClick={muteAll}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[#4a695f] hover:bg-emerald-100/60 dark:text-emerald-300"
                >
                  <VolumeX className="h-3.5 w-3.5" /> Tắt hết
                </button>
              </div>
              <div className="space-y-3">
                {AMBIENT_SOUNDS.map((sound) => (
                  <div key={sound.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#1c352d] dark:text-emerald-100">
                        {sound.label}
                      </span>
                      <span className="text-[10px] text-[#4a695f] dark:text-emerald-300/75">
                        {Math.round(volumes[sound.id] * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={volumes[sound.id]}
                      onChange={(e) => handleVolumeChange(sound.id, Number(e.target.value))}
                      className="w-full accent-[#2f6f5e]"
                    />
                    <p className="text-[10px] text-[#5c786e] dark:text-emerald-300/60">
                      {sound.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-emerald-200/70 bg-white/75 p-5 backdrop-blur dark:border-emerald-900/60 dark:bg-[#13221d]/80">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#1c352d] dark:text-emerald-100">
                <Music2 className="h-4 w-4 text-[#2f6f5e]" /> Nhạc từ YouTube Music / Spotify
              </h2>

              {activeEmbed?.embedUrl && (
                <div className="mb-3 overflow-hidden rounded-xl border border-emerald-200/70 dark:border-emerald-900">
                  <iframe
                    src={activeEmbed.embedUrl}
                    title={activeTrack?.title || 'Trình phát nhạc thiền'}
                    className={activeEmbed.platform === 'spotify' ? 'h-[152px] w-full' : 'h-48 w-full'}
                    allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                    loading="lazy"
                  />
                </div>
              )}

              <div className="mb-3 max-h-32 space-y-1.5 overflow-y-auto">
                {meditationTracks.map((track) => (
                  <div
                    key={track.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs',
                      activeTrack?.id === track.id
                        ? 'border-[#2f6f5e] bg-emerald-50/90 dark:bg-emerald-950/60'
                        : 'border-emerald-100 dark:border-emerald-900/50'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveTrackId(track.id)}
                      className="truncate text-left font-medium text-[#1c352d] dark:text-emerald-100"
                    >
                      {track.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMeditationTrack(track.id)}
                      className="text-emerald-700/60 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddTrack} className="space-y-2 border-t border-emerald-200/60 pt-3">
                <input
                  type="text"
                  value={newTrackTitle}
                  onChange={(e) => setNewTrackTitle(e.target.value)}
                  placeholder="Tên gợi nhớ (ví dụ: Mưa đêm thư giãn)"
                  className="w-full rounded-lg border border-emerald-200 bg-white/80 px-3 py-1.5 text-xs outline-none dark:border-emerald-900 dark:bg-[#0f1d18]"
                />
                <div className="flex gap-2">
                  <input
                    type="url"
                    required
                    value={newTrackUrl}
                    onChange={(e) => setNewTrackUrl(e.target.value)}
                    placeholder="Dán link YouTube / YouTube Music / Spotify..."
                    className="flex-1 rounded-lg border border-emerald-200 bg-white/80 px-3 py-1.5 text-xs outline-none dark:border-emerald-900 dark:bg-[#0f1d18]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#2f6f5e] px-3 py-1.5 text-xs font-medium text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Thêm
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
