import { useEffect, useState } from 'react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { Plus, ChevronRight, GripVertical } from 'lucide-react';
import api from '../lib/api';
import Badge from '../components/Badge';
import Modal from '../components/Modal';

const STAGES = ['PREPARING_DOCS', 'APPLIED', 'CONDITIONAL_OFFER', 'UNCONDITIONAL_OFFER', 'VISA_IN_PROGRESS', 'VISA_APPROVED', 'ENROLLED'];
const STAGE_LABEL = { PREPARING_DOCS: 'Preparing Docs', APPLIED: 'Applied', CONDITIONAL_OFFER: 'Conditional Offer', UNCONDITIONAL_OFFER: 'Unconditional Offer / COE', VISA_IN_PROGRESS: 'Visa In Progress', VISA_APPROVED: 'Visa Approved', ENROLLED: 'Enrolled' };
const VISA_STAGE_LABEL = { FINANCIAL_DOCUMENTATION: 'Financial Documentation', MEDICAL_CHECK: 'Medical Check', BIOMETRICS: 'Biometrics', VISA_LODGEMENT: 'Visa Lodgement', VISA_DECISION: 'Visa Decision' };

export default function Pipeline() {
  const [board, setBoard] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeApp, setActiveApp] = useState(null);
  const [dragError, setDragError] = useState('');

  async function load() {
    const { data } = await api.get('/applications/board');
    setBoard(data);
  }
  useEffect(() => { load(); }, []);

  async function moveStage(id, stage) {
    await api.patch(`/applications/${id}/stage`, { stage });
    load();
  }

  async function handleDragEnd(result) {
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    // optimistic update so the card doesn't snap back while the request is in flight
    setBoard((prev) => {
      const next = { ...prev };
      const sourceList = Array.from(next[source.droppableId]);
      const [moved] = sourceList.splice(source.index, 1);
      next[source.droppableId] = sourceList;
      const destList = Array.from(next[destination.droppableId] || []);
      destList.splice(destination.index, 0, { ...moved, stage: destination.droppableId });
      next[destination.droppableId] = destList;
      return next;
    });

    try {
      await api.patch(`/applications/${draggableId}/stage`, { stage: destination.droppableId });
    } catch (err) {
      setDragError(err.response?.data?.error || 'Could not move this application — reverting.');
      load();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Application Pipeline</h1>
          <p className="text-sm text-muted">Drag a card between stages, or use Advance. Preparing docs → Applied → Offer → Visa → Enrolled.</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-navy-light">
          <Plus size={16} /> New Application
        </button>
      </div>

      {dragError && (
        <div className="bg-danger-soft text-danger text-sm rounded-lg px-4 py-2.5 flex items-center justify-between">
          {dragError}
          <button onClick={() => setDragError('')} className="font-bold">&times;</button>
        </div>
      )}

      {!board ? <p className="text-sm text-muted">Loading…</p> : (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex gap-4 overflow-x-auto pb-4">
            {STAGES.map((stage) => (
              <div key={stage} className="min-w-[260px] flex-1">
                <div className="flex items-center gap-2 mb-3 px-1">
                  <div className="pathway-dot" />
                  <h3 className="font-display font-bold text-sm">{STAGE_LABEL[stage]}</h3>
                  <span className="text-xs text-muted ml-auto">{board[stage]?.length || 0}</span>
                </div>
                <Droppable droppableId={stage}>
                  {(provided, snapshot) => (
                    <div ref={provided.innerRef} {...provided.droppableProps}
                      className={`space-y-2 min-h-[60px] rounded-xl transition-colors ${snapshot.isDraggingOver ? 'bg-gold-soft/50' : ''}`}>
                      {board[stage]?.map((app, index) => (
                        <Draggable key={app.id} draggableId={app.id} index={index}>
                          {(dragProvided, dragSnapshot) => (
                            <div ref={dragProvided.innerRef} {...dragProvided.draggableProps} {...dragProvided.dragHandleProps}
                              onClick={() => setActiveApp(app)}
                              className={`bg-card border rounded-xl p-3 cursor-pointer transition-colors ${dragSnapshot.isDragging ? 'border-gold shadow-lg' : 'border-border hover:border-gold'}`}>
                              <div className="flex items-start gap-1.5">
                                <GripVertical size={14} className="text-muted mt-0.5 shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <div className="font-semibold text-sm truncate">{app.studentName}</div>
                                  <div className="text-xs text-muted truncate">{app.institutionName} · {app.institutionCountry}</div>
                                  <div className="text-xs text-muted mt-1 truncate">{app.courseName}</div>
                                  {app.counselorName && <div className="text-[11px] text-muted mt-2">Counselor: {app.counselorName}</div>}
                                </div>
                              </div>
                              <div className="mt-2 flex items-center justify-end">
                                {STAGES.indexOf(stage) < STAGES.length - 1 && (
                                  <button onClick={(e) => { e.stopPropagation(); moveStage(app.id, STAGES[STAGES.indexOf(stage) + 1]); }}
                                    className="flex items-center gap-1 text-xs font-semibold text-gold hover:underline">
                                    Advance <ChevronRight size={12} />
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </div>
            ))}
          </div>
        </DragDropContext>
      )}

      <CreateApplicationModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load(); }} />
      <ApplicationDetailModal app={activeApp} onClose={() => setActiveApp(null)} onChanged={load} />
    </div>
  );
}

function CreateApplicationModal({ open, onClose, onCreated }) {
  const [students, setStudents] = useState([]);
  const [institutions, setInstitutions] = useState([]);
  const [form, setForm] = useState({ studentId: '', institutionId: '', courseName: '', intake: '', tuitionFeeQuoted: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.get('/students').then((r) => setStudents(r.data));
    api.get('/prm/institutions').then((r) => setInstitutions(r.data));
  }, [open]);

  function update(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/applications', { ...form, tuitionFeeQuoted: form.tuitionFeeQuoted ? Number(form.tuitionFeeQuoted) : undefined });
      setForm({ studentId: '', institutionId: '', courseName: '', intake: '', tuitionFeeQuoted: '' });
      onCreated();
    } finally { setSaving(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Start new application">
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-muted mb-1">Student</label>
          <select required value={form.studentId} onChange={(e) => update('studentId', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
            <option value="">Select student…</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.phone}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-muted mb-1">Institution</label>
          <select required value={form.institutionId} onChange={(e) => update('institutionId', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
            <option value="">Select institution…</option>
            {institutions.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.country})</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-muted mb-1">Course name</label>
          <input required value={form.courseName} onChange={(e) => update('courseName', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Intake</label>
            <input required placeholder="Sep 2026" value={form.intake} onChange={(e) => update('intake', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Tuition quoted (NPR)</label>
            <input type="number" value={form.tuitionFeeQuoted} onChange={(e) => update('tuitionFeeQuoted', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
          </div>
        </div>
        <button disabled={saving} className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold">{saving ? 'Saving…' : 'Create application'}</button>
      </form>
    </Modal>
  );
}

function ApplicationDetailModal({ app, onClose, onChanged }) {
  const [detail, setDetail] = useState(null);

  async function load() {
    if (!app) return setDetail(null);
    const { data } = await api.get(`/applications/${app.id}`);
    setDetail(data);
  }
  useEffect(() => { load(); }, [app]);

  if (!app) return null;

  async function updateVisaStage(stageId, status) {
    await api.patch(`/applications/visa-stages/${stageId}`, { status });
    load();
    onChanged();
  }

  return (
    <Modal open={!!app} onClose={onClose} title={`${app.studentName} — ${app.institutionName}`} wide>
      {!detail ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="space-y-5">
          <div className="flex items-center gap-2">
            <Badge value={detail.stage} />
            <span className="text-sm text-muted">{detail.courseName} · {detail.intake}</span>
          </div>

          {detail.visaStages?.length > 0 && (
            <div>
              <h4 className="font-display font-bold text-sm mb-2">Visa Processing Stages</h4>
              <div className="space-y-2">
                {detail.visaStages.map((vs) => (
                  <div key={vs.id} className="flex items-center justify-between bg-navy-soft rounded-lg px-3 py-2.5 text-sm">
                    <span className="font-medium">{VISA_STAGE_LABEL[vs.stageType]}</span>
                    <div className="flex items-center gap-2">
                      <Badge value={vs.status} />
                      <select value={vs.status} onChange={(e) => updateVisaStage(vs.id, e.target.value)} className="text-xs border border-border rounded px-1.5 py-1">
                        {['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'BLOCKED'].map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {detail.documents?.length > 0 && (
            <div>
              <h4 className="font-display font-bold text-sm mb-2">Application-specific documents</h4>
              <div className="space-y-1.5">
                {detail.documents.map((d) => (
                  <div key={d.id} className="flex items-center justify-between text-sm bg-navy-soft rounded-lg px-3 py-2">
                    <span>{d.label}</span>
                    <Badge value={d.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
