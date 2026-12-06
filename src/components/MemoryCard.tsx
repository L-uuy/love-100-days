import React, { useEffect, useRef } from 'react';
import type { FlowerId, MemoryItem } from '../types';

interface MemoryCardProps {
  memory: MemoryItem | null;
  litCount: number;
  totalCount: number;
  onClose: () => void;
  onNavigate: (delta: -1 | 1) => void;
}

/**
 * 当尚未放入合照时，渲染与这朵花一一对应的绘本风植物标本压花画板
 */
const BotanicalPlate: React.FC<{ id: FlowerId; accent: string; glow: string }> = ({
  id,
  accent,
  glow,
}) => {
  return (
    <div className="specimen-plate">
      <svg viewBox="0 0 320 170" width="100%" height="100%" aria-hidden="true">
        <defs>
          <radialGradient id={`halo-${id}`} cx="50%" cy="48%" r="48%">
            <stop offset="0%" stopColor={glow} stopOpacity="0.34" />
            <stop offset="65%" stopColor={accent} stopOpacity="0.08" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="320" height="170" fill={`url(#halo-${id})`} />
        <rect
          x="10"
          y="10"
          width="300"
          height="150"
          rx="6"
          fill="none"
          stroke="rgba(186, 232, 218, 0.18)"
          strokeWidth="0.8"
        />
        {/* Delicate stem */}
        <path d="M160 148 C158 118, 162 102, 160 76" stroke="#7cb88c" strokeWidth="1.5" fill="none" />
        <path
          d="M160 120 C142 112, 134 102, 145 97 C153 96, 158 108, 160 120 Z"
          fill="#6ba87e"
          opacity="0.58"
        />
        <path
          d="M160 108 C178 100, 186 90, 175 85 C167 84, 162 96, 160 108 Z"
          fill="#7fc295"
          opacity="0.54"
        />

        {/* Stylized emblem matching the exact flower variety */}
        {id === 'blue-lily' && (
          <g transform="translate(160,68)">
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <ellipse
                key={deg}
                cx="0"
                cy="-22"
                rx="11"
                ry="24"
                transform={`rotate(${deg})`}
                fill="#f5faf4"
                stroke="#4689e6"
                strokeWidth="2.2"
                opacity="0.92"
              />
            ))}
            <circle cx="0" cy="0" r="6" fill="#d9f0c2" />
          </g>
        )}

        {id === 'sky-star' && (
          <g transform="translate(160,68)">
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <path
                key={deg}
                d="M0 0 C-9 -14, -7 -32, 0 -40 C7 -32, 9 -14, 0 0 Z"
                transform={`rotate(${deg})`}
                fill="#74b5f5"
                opacity="0.86"
              />
            ))}
            <circle cx="0" cy="0" r="5.5" fill="#f5d77a" />
          </g>
        )}

        {id === 'mint-tulip' && (
          <g transform="translate(160,70)">
            {[-34, 0, 34].map((deg, idx) => (
              <ellipse
                key={deg}
                cx="0"
                cy="-18"
                rx={idx === 1 ? 15 : 13}
                ry="26"
                transform={`rotate(${deg})`}
                fill={idx === 1 ? '#f7fbf2' : '#c6ebc4'}
                opacity="0.9"
              />
            ))}
            <circle cx="0" cy="-6" r="5" fill="#f4d573" />
          </g>
        )}

        {id === 'mint-scabiosa' && (
          <g transform="translate(160,68)">
            {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => (
              <circle
                key={deg}
                cx={Math.cos((deg * Math.PI) / 180) * 18}
                cy={Math.sin((deg * Math.PI) / 180) * 18}
                r="10"
                fill="#a8e6d2"
                opacity="0.72"
              />
            ))}
            <circle cx="0" cy="0" r="14" fill="#d4f7ec" opacity="0.88" />
          </g>
        )}

        {id === 'ice-rose' && (
          <g transform="translate(160,68)">
            <g transform="translate(-18,-2)">
              <circle cx="0" cy="0" r="20" fill="#8bc9f2" opacity="0.85" />
              <circle cx="0" cy="0" r="13" fill="#b8e0fa" opacity="0.9" />
              <circle cx="0" cy="0" r="6" fill="#e8f6ff" />
            </g>
            <g transform="translate(18,4)">
              <circle cx="0" cy="0" r="18" fill="#9ed89d" opacity="0.85" />
              <circle cx="0" cy="0" r="11" fill="#c7ecc4" opacity="0.9" />
              <circle cx="0" cy="0" r="5" fill="#eefae9" />
            </g>
          </g>
        )}

        {id === 'delphinium' && (
          <g transform="translate(160,72)">
            {[-32, -16, 0, 16].map((dy, idx) => (
              <g key={dy} transform={`translate(${idx % 2 === 0 ? -9 : 9}, ${dy})`}>
                {[0, 72, 144, 216, 288].map((deg) => (
                  <circle
                    key={deg}
                    cx={Math.cos((deg * Math.PI) / 180) * 6}
                    cy={Math.sin((deg * Math.PI) / 180) * 6}
                    r="4.5"
                    fill={idx === 0 ? '#eef7ea' : '#9ccdf7'}
                    opacity="0.86"
                  />
                ))}
              </g>
            ))}
          </g>
        )}

        {id === 'green-stock' && (
          <g transform="translate(160,70)">
            {[
              [-14, 6, 12, '#9ce084'],
              [14, 2, 11, '#b6eaa0'],
              [0, -14, 13, '#eef8e8'],
              [-10, -16, 10, '#f8fcf5'],
              [10, -18, 9, '#c8f0b4'],
            ].map(([cx, cy, r, fill], idx) => (
              <circle key={idx} cx={Number(cx)} cy={Number(cy)} r={Number(r)} fill={String(fill)} opacity="0.86" />
            ))}
          </g>
        )}

        {/* Delicate archival corner ticks */}
        <circle cx="24" cy="24" r="1.5" fill={glow} opacity="0.6" />
        <circle cx="296" cy="24" r="1.5" fill={glow} opacity="0.6" />
        <circle cx="24" cy="146" r="1.5" fill={glow} opacity="0.6" />
        <circle cx="296" cy="146" r="1.5" fill={glow} opacity="0.6" />
      </svg>
    </div>
  );
};

/**
 * 去 UI 化的植物标本签 / 浮光回忆卡：
 * 不遮挡聚焦的发光花朵，以半透明雾面羊皮纸与纤细金绿细线呈现。
 */
export const MemoryCard: React.FC<MemoryCardProps> = ({
  memory,
  litCount,
  totalCount,
  onClose,
  onNavigate,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (cardRef.current) {
      cardRef.current.scrollTop = 0;
    }
  }, [memory?.id]);

  if (!memory) return null;

  return (
    <aside className="memory-drawer" role="dialog" aria-label={memory.title}>
      <div
        ref={cardRef}
        className="memory-card"
        style={{ '--accent': memory.accentColor, '--glow': memory.glowColor } as React.CSSProperties}
      >
        <div className="memory-top">
          <div className="memory-tag-group">
            <span className="memory-day">{memory.dayLabel}</span>
            <span className="memory-dot">·</span>
            <span className="memory-flower">{memory.flowerName}</span>
          </div>
          <button className="ghost-action" onClick={onClose} aria-label="收起回忆">
            收起 ✕
          </button>
        </div>

        <div className="memory-latin">{memory.latinSubtitle}</div>

        <div className="memory-photo-frame">
          {memory.photo ? (
            <img src={memory.photo} alt={memory.photoCaption} loading="eager" />
          ) : (
            <BotanicalPlate id={memory.id} accent={memory.accentColor} glow={memory.glowColor} />
          )}
          <div className="memory-photo-cap">{memory.photoCaption}</div>
        </div>

        <h2 className="memory-title">{memory.title}</h2>
        <div className="memory-subtitle">{memory.subtitle}</div>

        <p className="memory-story">{memory.story}</p>
        <blockquote className="memory-whisper">{memory.whisper}</blockquote>

        <div className="memory-footer">
          <button className="ghost-action" onClick={() => onNavigate(-1)}>
            ← 上一朵
          </button>
          <span className="memory-progress">
            已点亮 {litCount} / {totalCount}
          </span>
          <button className="ghost-action" onClick={() => onNavigate(1)}>
            下一朵 →
          </button>
        </div>
      </div>
    </aside>
  );
};
