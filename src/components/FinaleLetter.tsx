import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { COUPLE_CONFIG } from '../data/memories';
import { currentPhoto, loadPhoto } from '../scene/memoryPhotos';

interface FinaleLetterProps {
  open: boolean;
  onClose: () => void;
}

/**
 * 第 100 天终幕长信：点亮全部 7 朵花或轻触花束奶白丝带后浮现。
 */
export const FinaleLetter: React.FC<FinaleLetterProps> = ({ open, onClose }) => {
  const letterRef = useRef<HTMLElement | null>(null);
  const photoFrame = useRef<HTMLDivElement>(null);
  const photoUrl = COUPLE_CONFIG.finalePhoto;

  useLayoutEffect(() => {
    const frame = photoFrame.current;
    if (!open || !photoUrl || !frame) return;
    let mounted = true;
    const showPhoto = (image: HTMLImageElement | null) => {
      if (!mounted || !image || image === frame.firstChild) return;
      image.alt = '生日那天，你捧着我送的花';
      frame.replaceChildren(image);
    };
    // Mount the same decoded image used by the birthday card before paint.
    showPhoto(currentPhoto(photoUrl));
    void loadPhoto(photoUrl).then(showPhoto);
    return () => { mounted = false; };
  }, [open, photoUrl]);

  useEffect(() => {
    if (open) {
      letterRef.current?.focus();
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="finale-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={COUPLE_CONFIG.finaleLetterTitle}
    >
      <article
        ref={letterRef}
        tabIndex={-1}
        className="finale-letter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="finale-header">
          <span className="finale-kicker">DAY {COUPLE_CONFIG.anniversaryDay} · FOREVER IN BLOOM</span>
          <button className="ghost-action" onClick={onClose}>
            回到花房 ✕
          </button>
        </div>

        <p className="finale-quote">“{COUPLE_CONFIG.finaleQuote}”</p>

        <div className={COUPLE_CONFIG.finalePhoto ? 'finale-body-grid' : 'finale-body-single'}>
          {COUPLE_CONFIG.finalePhoto && (
            <div className="finale-photo-wrap">
              <div ref={photoFrame} className="finale-photo-frame" />
              <span className="finale-photo-note">{COUPLE_CONFIG.startDate}</span>
            </div>
          )}

          <div className="finale-text-col">
            <h2 className="finale-title">{COUPLE_CONFIG.finaleLetterTitle}</h2>
            {COUPLE_CONFIG.finaleLetterParagraphs.map((para, i) => (
              <p key={i} className="finale-para">
                {para}
              </p>
            ))}
            <div className="finale-sign">{COUPLE_CONFIG.finaleSignature}</div>
          </div>
        </div>
      </article>
    </div>
  );
};
