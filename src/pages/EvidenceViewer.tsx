import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';

const EvidenceViewer: React.FC = () => {
  const { mediaId = '' } = useParams();
  const { t } = useTranslation();
  const [url, setUrl] = useState<string | null>(null);
  const [mime, setMime] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setUrl(null); setError(false);
    api.reportBuilderProjects.getEvidenceBlob(mediaId).then(async (blob) => {
      if (!active) return;
      setMime(blob.type);
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [mediaId]);
  return <main className="mx-auto max-w-5xl space-y-4 p-4" aria-labelledby="evidence-viewer-title">
    <h1 id="evidence-viewer-title" tabIndex={-1} className="text-2xl font-bold text-white">{t('evidence_viewer_title')}</h1>
    {!url && !error && <p role="status">{t('loading_ellipsis')}</p>}
    {error && <p role="alert" className="rounded-lg border border-rose-700 p-4 text-rose-200">{t('evidence_unavailable')}</p>}
    {url && mime.startsWith('image/') && <img src={url} alt={t('evidence_original_image')} className="mx-auto h-auto max-h-[80vh] max-w-full object-contain" />}
    {url && mime.startsWith('video/') && <video src={url} controls className="mx-auto max-h-[80vh] max-w-full" aria-label={t('evidence_video')} />}
    {url && !mime.startsWith('image/') && !mime.startsWith('video/') && <p className="text-slate-300">{t('evidence_download_help')}</p>}
    {url && <a href={url} download className="btn-primary inline-flex items-center rounded-xl px-6 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2">{t('evidence_download')}</a>}
  </main>;
};
export default EvidenceViewer;
