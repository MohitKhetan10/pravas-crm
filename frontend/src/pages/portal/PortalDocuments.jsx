import { useEffect, useRef, useState } from 'react';
import { FileCheck2, FileX2, FileClock, Upload } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import Badge from '../../components/Badge';

const ICON = { VERIFIED: FileCheck2, REJECTED: FileX2, PENDING: FileClock, UPLOADED: FileClock };

export default function PortalDocuments() {
  const { user } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [uploadingId, setUploadingId] = useState(null);
  const fileInputRef = useRef(null);
  const pendingDocRef = useRef(null);

  async function load() {
    const { data } = await api.get('/portal/documents');
    setDocuments(data);
  }
  useEffect(() => { load(); }, []);

  function triggerUpload(docId) {
    pendingDocRef.current = docId;
    fileInputRef.current?.click();
  }

  async function handleFileChosen(e) {
    const file = e.target.files?.[0];
    const docId = pendingDocRef.current;
    if (!file || !docId) return;
    setUploadingId(docId);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await api.post(`/students/${user.studentId}/documents/${docId}/upload`, formData);
      await load();
    } catch (err) {
      alert(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploadingId(null);
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Documents</h1>
        <p className="text-sm text-muted">Upload each item below. Your counselor will verify them once uploaded.</p>
      </div>

      <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChosen} accept=".pdf,.jpg,.jpeg,.png" />

      <div className="space-y-2">
        {documents.map((d) => {
          const Icon = ICON[d.status] || FileClock;
          return (
            <div key={d.id} className="bg-card border border-border rounded-xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Icon size={20} className="text-muted shrink-0" />
                <div className="min-w-0">
                  <div className="font-medium text-sm">{d.label}</div>
                  {d.status === 'REJECTED' && d.rejectionReason && (
                    <div className="text-xs text-danger mt-0.5">Re-upload needed: {d.rejectionReason}</div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge value={d.status} />
                {d.status !== 'VERIFIED' && (
                  <button onClick={() => triggerUpload(d.id)} disabled={uploadingId === d.id}
                    className="flex items-center gap-1.5 bg-navy text-white px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-60">
                    <Upload size={13} /> {uploadingId === d.id ? 'Uploading…' : d.fileUrl ? 'Re-upload' : 'Upload'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {!documents.length && <p className="text-sm text-muted">No document checklist yet — your counselor will set this up.</p>}
      </div>
    </div>
  );
}
