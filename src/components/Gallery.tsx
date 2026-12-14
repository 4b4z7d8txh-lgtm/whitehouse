import { useEffect, useState } from 'react';
import type { GallerySnapshot } from '../types';
import { ROOMS } from '../lib/rooms';
import { Icon } from './Icons';
import { Modal } from './Modal';

export interface GalleryEntry {
  snap: GallerySnapshot;
  thumbUrl: string;
}

const when = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) +
  ' ' +
  new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** The small "My Gallery" area beside the tools. */
export function GalleryStrip({ entries, onOpen }: { entries: GalleryEntry[]; onOpen: (id?: string) => void }) {
  return (
    <section className="panel-block gallery-strip" aria-label="My Gallery">
      <div className="gallery-strip-head">
        <h2 className="panel-title">My Gallery</h2>
        {entries.length > 0 && (
          <button type="button" className="chip-btn" onClick={() => onOpen()}>
            See all ({entries.length})
          </button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="panel-note">Tap the camera to keep a picture of your favourite rooms here.</p>
      ) : (
        <div className="gallery-thumbs">
          {entries.slice(0, 4).map((e) => (
            <button key={e.snap.id} type="button" className="thumb-btn" onClick={() => onOpen(e.snap.id)} aria-label={`Open ${ROOMS[e.snap.roomId].name} picture`}>
              <img src={e.thumbUrl} alt="" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

interface ModalProps {
  entries: GalleryEntry[];
  initialId?: string;
  onClose: () => void;
  onDelete: (id: string) => void;
  onDownload: (snap: GallerySnapshot) => void;
}

export function GalleryModal({ entries, initialId, onClose, onDelete, onDownload }: ModalProps) {
  const [viewId, setViewId] = useState<string | undefined>(initialId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const viewing = entries.find((e) => e.snap.id === viewId);
  const [fullUrl, setFullUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!viewing) return;
    const url = URL.createObjectURL(viewing.snap.full);
    setFullUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [viewing]);

  useEffect(() => setConfirmDelete(false), [viewId]);

  if (viewing) {
    return (
      <Modal title={ROOMS[viewing.snap.roomId].name} onClose={onClose} wide>
        <img className="gallery-big" src={fullUrl ?? viewing.thumbUrl} alt={`Your ${ROOMS[viewing.snap.roomId].name}`} />
        <p className="gallery-date">Saved {when(viewing.snap.createdAt)}</p>
        {confirmDelete ? (
          <div className="confirm-row">
            <span>Take this picture out of your gallery?</span>
            <button type="button" className="big-btn soft" onClick={() => setConfirmDelete(false)}>
              No, keep it
            </button>
            <button
              type="button"
              className="big-btn"
              onClick={() => {
                onDelete(viewing.snap.id);
                setViewId(undefined);
              }}
            >
              Yes, remove
            </button>
          </div>
        ) : (
          <div className="confirm-row">
            <button type="button" className="big-btn soft" onClick={() => setViewId(undefined)}>
              Back to gallery
            </button>
            <button type="button" className="big-btn" onClick={() => onDownload(viewing.snap)}>
              <Icon name="download" size={24} /> Download
            </button>
            <button type="button" className="big-btn soft" onClick={() => setConfirmDelete(true)}>
              <Icon name="trash" size={24} /> Remove
            </button>
          </div>
        )}
      </Modal>
    );
  }

  return (
    <Modal title="My Gallery" onClose={onClose} wide>
      {entries.length === 0 ? (
        <p className="empty-note">No pictures yet. Decorate a room, then tap the camera button to save it here!</p>
      ) : (
        <div className="gallery-grid">
          {entries.map((e) => (
            <button key={e.snap.id} type="button" className="gallery-card" onClick={() => setViewId(e.snap.id)}>
              <img src={e.thumbUrl} alt="" />
              <span>{ROOMS[e.snap.roomId].name}</span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
