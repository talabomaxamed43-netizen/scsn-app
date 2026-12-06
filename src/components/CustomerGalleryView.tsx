import React, { useEffect, useState } from 'react';
import { ArrowLeft, Camera, Download, KeyRound, Lock, QrCode, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatBytes } from '../lib/api.ts';

interface GalleryPhoto {
  id: number;
  fileName: string;
  sizeBytes: number;
  storageUrl: string;
  manualPhotoCode: string | null;
  isWatermarked: boolean;
  downloadCount: number;
}

interface GalleryResponse {
  event: {
    id: number;
    title: string;
    eventCode: string;
    eventDate: string;
    location: string;
    studioName: string;
  };
  participant: {
    id: number;
    fullName: string;
    photoCode: string;
  };
  photos: GalleryPhoto[];
}

interface CustomerGalleryViewProps {
  initialQrToken?: string;
  initialEventCode?: string;
  onBack?: () => void;
}

export const CustomerGalleryView: React.FC<CustomerGalleryViewProps> = ({
  initialQrToken = '',
  initialEventCode = '',
  onBack,
}) => {
  const { t, lang } = useAuth();
  const [qrToken, setQrToken] = useState(initialQrToken);
  const [eventCode, setEventCode] = useState(initialEventCode);
  const [photoCode, setPhotoCode] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gallery, setGallery] = useState<GalleryResponse | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<GalleryPhoto | null>(null);

  const loadGallery = async (params: URLSearchParams) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/gallery/access?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to unlock gallery.');
      }
      setGallery(data);
    } catch (err: any) {
      setError(err.message || 'Unable to access gallery.');
      setGallery(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQrToken) {
      const params = new URLSearchParams({ qrToken: initialQrToken });
      loadGallery(params);
    }
  }, [initialQrToken]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (qrToken.trim()) {
      loadGallery(new URLSearchParams({ qrToken: qrToken.trim() }));
      return;
    }
    if (!eventCode.trim() || !photoCode.trim() || !pin.trim()) {
      setError(
        lang === 'so'
          ? 'Fadlan geli Koodka Munaasabadda, Koodka Sawirka, iyo PIN-ka.'
          : 'Please enter Event Code, Photo Code, and Gallery PIN.'
      );
      return;
    }
    loadGallery(
      new URLSearchParams({
        eventCode: eventCode.trim().toUpperCase(),
        photoCode: photoCode.trim().toUpperCase(),
        pin: pin.trim(),
      })
    );
  };

  const handleDownload = async (photo: GalleryPhoto) => {
    try {
      if (qrToken) {
        await fetch(`/api/gallery/photo/${photo.id}/download`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qrToken }),
        });
      }
      const link = document.createElement('a');
      link.href = photo.storageUrl;
      link.download = photo.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // fallback direct open
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      {onBack && (
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{lang === 'so' ? 'Ku noqo bogga hore' : 'Back to SnapQR'}</span>
        </button>
      )}

      {!gallery ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-2xl mx-auto">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                {t('galleryLookupTitle')}
              </h2>
              <p className="text-sm text-slate-600 mt-1.5">{t('galleryLookupDesc')}</p>
            </div>
            <div className="p-2.5 bg-slate-100 rounded-lg text-slate-700 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t('eventCode')}
                </label>
                <input
                  type="text"
                  value={eventCode}
                  onChange={(e) => setEventCode(e.target.value)}
                  placeholder="WED-2026-014"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t('photoCode')}
                </label>
                <input
                  type="text"
                  value={photoCode}
                  onChange={(e) => setPhotoCode(e.target.value)}
                  placeholder="VIP-101"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t('galleryPin')}
                </label>
                <input
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="4829"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                {lang === 'so'
                  ? 'Ama geli QR Token toos ah (Ikhtiyaari)'
                  : 'Or paste direct QR Access Token (Optional)'}
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={qrToken}
                  onChange={(e) => setQrToken(e.target.value)}
                  placeholder="pt_vip101_wed014"
                  className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{loading ? t('loading') : t('unlockGallery')}</span>
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {lang === 'so' ? 'Tusaale tijaabo ah:' : 'Sample guest credentials:'}{' '}
                <span className="font-mono text-slate-700">WED-2026-014 · VIP-101 · PIN 4829</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setEventCode('WED-2026-014');
                  setPhotoCode('VIP-101');
                  setPin('4829');
                  setQrToken('');
                  loadGallery(
                    new URLSearchParams({
                      eventCode: 'WED-2026-014',
                      photoCode: 'VIP-101',
                      pin: '4829',
                    })
                  );
                }}
                className="text-slate-900 font-medium underline hover:text-slate-700"
              >
                {lang === 'so' ? 'Fur tusaalaha' : 'Load sample gallery'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                <span>{gallery.event.studioName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{gallery.event.eventCode}</span>
                <span aria-hidden="true">·</span>
                <span>{gallery.event.eventDate}</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">{gallery.event.title}</h2>
              <p className="text-sm text-slate-600 mt-1">
                {lang === 'so' ? 'Albamka Gaarka ah:' : 'Private Gallery for'}{' '}
                <span className="font-semibold text-slate-900">{gallery.participant.fullName}</span>{' '}
                <span className="font-mono text-xs text-slate-500">
                  ({gallery.participant.photoCode})
                </span>
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <div className="text-xs text-slate-500">
                  {lang === 'so' ? 'Sawirradaada' : 'Assigned Photos'}
                </div>
                <div className="text-xl font-bold font-mono text-slate-900">
                  {gallery.photos.length}
                </div>
              </div>
              <button
                onClick={() => {
                  setGallery(null);
                  setQrToken('');
                }}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {lang === 'so' ? 'Beddel Albamka' : 'Switch Gallery'}
              </button>
            </div>
          </div>

          {gallery.photos.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <Camera className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="text-sm text-slate-600">
                {lang === 'so'
                  ? 'Sawirro weli looma soo gelin koodkaaga.'
                  : 'No photos have been assigned to your photo code yet.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {gallery.photos.map((photo) => (
                <div
                  key={photo.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(photo)}
                    className="relative aspect-[4/3] bg-slate-100 overflow-hidden group text-left"
                  >
                    <img
                      src={photo.storageUrl}
                      alt={photo.fileName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  </button>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {photo.fileName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">
                        {formatBytes(photo.sizeBytes)} · {photo.manualPhotoCode || gallery.participant.photoCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownload(photo)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{lang === 'so' ? 'Soo degso' : 'Download'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {lightboxPhoto && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
          <div className="relative max-w-4xl w-full bg-white rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <QrCode className="w-4 h-4 text-slate-500" />
                <span>{lightboxPhoto.fileName}</span>
              </div>
              <button
                onClick={() => setLightboxPhoto(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[75vh]">
              <img
                src={lightboxPhoto.storageUrl}
                alt={lightboxPhoto.fileName}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
