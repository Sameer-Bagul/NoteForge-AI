import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search, Play, Copy, Check, Download, AlignLeft, ListFilter,
  FileText, Clock, Sparkles, Loader2, RefreshCw, AlertCircle, X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ExtractedTranscript, VideoChapter, tauriApi, isTauri } from '@/services/tauri';
import { TopicIndex } from '@/types';
import { SelectionPopover } from './SelectionPopover';

export interface TranscriptTabProps {
  transcripts?: ExtractedTranscript[];
  videoId?: string;
  notebookTitle?: string;
  topics?: TopicIndex[];
  onSeek?: (seconds: number) => void;
  currentTime?: number | null;
  onAskCopilot?: (selectedText: string, prompt?: string) => void;
  onTranscriptLoaded?: (transcripts: ExtractedTranscript[]) => void;
}

function formatSeconds(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const TranscriptTab: React.FC<TranscriptTabProps> = ({
  transcripts: initialTranscripts,
  videoId,
  notebookTitle,
  topics = [],
  onSeek,
  currentTime,
  onAskCopilot,
  onTranscriptLoaded,
}) => {
  const [transcripts, setTranscripts] = useState<ExtractedTranscript[]>(initialTranscripts || []);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'timeline' | 'prose'>('timeline');
  const [copied, setCopied] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const activeSegmentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialTranscripts && initialTranscripts.length > 0) {
      setTranscripts(initialTranscripts);
    } else if (videoId) {
      // Check if transcript is cached in SQLite
      tauriApi.getTranscript(videoId).then((rec) => {
        if (rec) {
          let segments = [];
          try {
            segments = JSON.parse(rec.segments_json);
          } catch {
            segments = [];
          }
          const recovered: ExtractedTranscript = {
            video_id: rec.video_id,
            video_info: {
              id: rec.video_id,
              title: rec.title,
            },
            segments,
            full_text: rec.full_text,
          };
          setTranscripts([recovered]);
          onTranscriptLoaded?.([recovered]);
        }
      }).catch(() => {});
    }
  }, [initialTranscripts, videoId, onTranscriptLoaded]);

  // Flatten segments across transcript sources
  const allSegments = useMemo(() => {
    return transcripts.flatMap(t => t.segments || []);
  }, [transcripts]);

  const totalWords = useMemo(() => {
    return transcripts.reduce((acc, t) => acc + (t.full_text || '').split(/\s+/).filter(Boolean).length, 0);
  }, [transcripts]);

  const filteredSegments = useMemo(() => {
    if (!search.trim()) return allSegments;
    const q = search.toLowerCase();
    return allSegments.filter(s => s.text.toLowerCase().includes(q));
  }, [allSegments, search]);

  // Group segments by chapter if topics exist
  const chaptersWithSegments = useMemo(() => {
    if (topics.length === 0) {
      return [{
        title: 'Full Video Transcript',
        startTime: 0,
        endTime: Infinity,
        segments: filteredSegments,
      }];
    }

    return topics.map((topic, idx) => {
      const nextTopic = topics[idx + 1];
      const start = topic.startTime ?? 0;
      const end = topic.endTime ?? (nextTopic?.startTime ?? Infinity);

      const segments = filteredSegments.filter(s => {
        const segStart = s.start;
        return segStart >= start && (end === Infinity || segStart < end);
      });

      return {
        id: topic.id,
        title: `Chapter ${idx + 1}: ${topic.title}`,
        timeDisplay: topic.timeDisplay || formatSeconds(start),
        startTime: start,
        endTime: end,
        segments,
      };
    });
  }, [topics, filteredSegments]);

  // Auto-fetch original transcript if missing
  const handleFetchTranscript = async () => {
    if (!videoId) return;
    setIsFetching(true);
    setFetchError(null);
    try {
      const res = await tauriApi.fetchTranscript(videoId);
      if (res && res.segments) {
        setTranscripts([res]);
        onTranscriptLoaded?.([res]);
        // Cache to SQLite
        await tauriApi.saveTranscript({
          video_id: res.video_info.id,
          title: res.video_info.title,
          duration: res.video_info.duration,
          full_text: res.full_text,
          segments_json: JSON.stringify(res.segments),
          extracted_at: new Date().toISOString(),
        }).catch(console.warn);

        toast({ title: 'Transcript recovered & stored in SQLite vault' });
      } else {
        throw new Error('No transcript data returned from YouTube.');
      }
    } catch (err: any) {
      console.error('Failed to fetch transcript:', err);
      setFetchError(err?.message || 'Unable to fetch transcript from YouTube.');
    } finally {
      setIsFetching(false);
    }
  };

  const handleCopy = async () => {
    const text = transcripts.map(t => t.full_text).join('\n\n');
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    toast({ title: 'Copied entire transcript to clipboard' });
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = (format: 'txt' | 'srt') => {
    let content = '';
    const mime = 'text/plain';

    if (format === 'txt') {
      content = transcripts.map(t => t.full_text).join('\n\n');
    } else {
      // Generate standard SRT format
      let srtIndex = 1;
      content = allSegments.map(s => {
        const startSec = s.start;
        const endSec = s.start + (s.duration || 3);
        const formatSrtTime = (sec: number) => {
          const h = Math.floor(sec / 3600).toString().padStart(2, '0');
          const m = Math.floor((sec % 3600) / 60).toString().padStart(2, '0');
          const sFloor = Math.floor(sec % 60).toString().padStart(2, '0');
          const ms = Math.floor((sec % 1) * 1000).toString().padStart(3, '0');
          return `${h}:${m}:${sFloor},${ms}`;
        };
        const block = `${srtIndex++}\n${formatSrtTime(startSec)} --> ${formatSrtTime(endSec)}\n${s.text}\n`;
        return block;
      }).join('\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(notebookTitle || 'transcript').replace(/[^a-z0-9]/gi, '_')}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast({ title: `Exported transcript as .${format}` });
  };

  // If no transcripts exist and none loading
  if (transcripts.length === 0 || allSegments.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center max-w-md mx-auto space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
          <FileText className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-foreground">Transcript Not Cached in Vault</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            This notebook was created prior to permanent transcript caching. You can fetch and store the original captions as an immutable source of truth now.
          </p>
        </div>

        {fetchError && (
          <div className="p-2.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
        )}

        {videoId ? (
          <Button
            size="sm"
            onClick={handleFetchTranscript}
            disabled={isFetching}
            className="h-8 text-xs px-4 gap-1.5 rounded-lg shadow-sm"
          >
            {isFetching ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Fetching captions from YouTube...
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                Fetch Original Transcript
              </>
            )}
          </Button>
        ) : (
          <p className="text-[11px] text-muted-foreground font-mono">No video identifier associated with this notebook.</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden select-text relative">
      {/* ── Top Toolbar ──────────────────────────────────────────────────────── */}
      <div className="p-3 border-b border-border/40 bg-muted/15 flex flex-wrap items-center justify-between gap-3 shrink-0 select-none">
        <div className="flex items-center gap-2.5 flex-1 min-w-[240px] max-w-md">
          <div className="relative w-full">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/60" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transcript keywords..."
              className="w-full bg-secondary/30 border border-border/40 rounded-xl pl-8 pr-7 py-1 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/80 transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* View Mode Switcher */}
          <div className="flex items-center p-0.5 rounded-lg bg-secondary/50 border border-border/40 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={cn(
                "flex items-center gap-1 px-2.5 py-1 rounded-md transition-all",
                viewMode === 'timeline' ? "bg-background text-foreground shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground"
              )}
              title="Timestamped Timeline with video seek"
            >
              <Clock className="w-3 h-3 text-primary" />
              <span>Timeline</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('prose')}
              className={cn(
                "flex items-center gap-1 px-2.5 py-1 rounded-md transition-all",
                viewMode === 'prose' ? "bg-background text-foreground shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground"
              )}
              title="Continuous prose reader mode"
            >
              <AlignLeft className="w-3 h-3 text-blue-400" />
              <span>Continuous</span>
            </button>
          </div>

          <div className="w-[1px] h-4 bg-border/40 mx-0.5 hidden sm:block" />

          {/* Copy Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopy}
            className="h-7 text-xs px-2.5 gap-1.5 rounded-lg border-border/40 hover:bg-muted/40 font-medium"
            title="Copy full transcript"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
          </Button>

          {/* Export Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleDownload('txt')}
            className="h-7 text-xs px-2.5 gap-1.5 rounded-lg border-border/40 hover:bg-muted/40 font-medium"
            title="Download text file"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
          </Button>
        </div>
      </div>

      {/* ── Subtitle Stats Bar ─────────────────────────────────────────────── */}
      <div className="px-4 py-1.5 border-b border-border/30 bg-card/30 flex items-center justify-between text-[11px] font-mono text-muted-foreground select-none">
        <span>
          {filteredSegments.length} segments {search && `(filtered from ${allSegments.length})`}
        </span>
        <span>
          ~{totalWords.toLocaleString()} words · Source of Truth
        </span>
      </div>

      {/* ── Transcript Scrollable Content ──────────────────────────────────── */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-8 scroll-smooth"
      >
        <div className="max-w-3xl mx-auto space-y-6">
          {viewMode === 'timeline' ? (
            // ── Timeline View: Segment Cards with Clickable Seek Chips ────────
            chaptersWithSegments.map((chap, cIdx) => (
              <div key={chap.id || cIdx} className="space-y-3">
                {/* Chapter Divider Header */}
                <div className="sticky top-0 z-10 py-1.5 bg-background/90 backdrop-blur-md border-b border-border/40 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-primary" />
                    <h4 className="text-xs font-semibold text-foreground tracking-tight">
                      {chap.title}
                    </h4>
                  </div>
                  {chap.timeDisplay && (
                    <button
                      type="button"
                      onClick={() => onSeek?.(chap.startTime)}
                      className="px-2 py-0.5 rounded bg-primary/10 hover:bg-primary/20 text-primary font-mono text-[10px] transition-colors flex items-center gap-1"
                    >
                      <Play className="w-2.5 h-2.5 fill-current" />
                      <span>{chap.timeDisplay}</span>
                    </button>
                  )}
                </div>

                {/* Segments List */}
                <div className="space-y-2">
                  {chap.segments.map((seg, sIdx) => {
                    const isActive = currentTime !== null && currentTime !== undefined &&
                      currentTime >= seg.start &&
                      currentTime < seg.start + (seg.duration || 4);

                    return (
                      <div
                        key={sIdx}
                        ref={isActive ? activeSegmentRef : undefined}
                        className={cn(
                          "group p-2.5 rounded-xl border transition-all flex items-start gap-3",
                          isActive
                            ? "bg-primary/10 border-primary/40 shadow-xs"
                            : "bg-card/40 border-border/30 hover:border-border/60 hover:bg-card/70"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onSeek?.(seg.start)}
                          className={cn(
                            "px-2 py-1 rounded-lg font-mono text-[11px] font-medium transition-all shrink-0 flex items-center gap-1",
                            isActive
                              ? "bg-primary text-primary-foreground font-bold shadow-xs"
                              : "bg-secondary text-muted-foreground group-hover:text-primary group-hover:bg-primary/10"
                          )}
                          title={`Seek video to ${formatSeconds(seg.start)}`}
                        >
                          <Play className="w-2.5 h-2.5 fill-current opacity-70 group-hover:opacity-100" />
                          <span>{formatSeconds(seg.start)}</span>
                        </button>

                        <p className="text-xs text-foreground/90 leading-relaxed font-sans pt-0.5 flex-1">
                          {seg.text}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            // ── Continuous Prose View: Fluid Article Layout ────────────────────
            chaptersWithSegments.map((chap, cIdx) => (
              <article key={chap.id || cIdx} className="space-y-3 pb-6 border-b border-border/30 last:border-b-0">
                <div className="flex items-center justify-between pb-1 border-b border-border/20">
                  <h3 className="text-sm font-bold text-foreground">
                    {chap.title}
                  </h3>
                  {chap.timeDisplay && (
                    <button
                      type="button"
                      onClick={() => onSeek?.(chap.startTime)}
                      className="px-2 py-0.5 rounded bg-secondary text-muted-foreground hover:text-foreground font-mono text-[10px] transition-colors"
                    >
                      {chap.timeDisplay}
                    </button>
                  )}
                </div>
                <div className="text-xs text-foreground/85 leading-relaxed space-y-3 font-serif sm:text-[13px]">
                  {chap.segments.map(s => s.text).join(' ')}
                </div>
              </article>
            ))
          )}
        </div>
      </div>

      {/* Select-to-Ask Popover on Transcript */}
      {onAskCopilot && (
        <SelectionPopover
          containerRef={containerRef}
          onAskCopilot={onAskCopilot}
        />
      )}
    </div>
  );
};
