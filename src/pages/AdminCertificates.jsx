import React, { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { selectCurrentUser } from "../store/slices/authSlice";
import { useNavigate } from "react-router-dom";
import { Award, Plus, X, Eye, Pencil, Trash2, Users, Palette } from "lucide-react";
import Header from "../components/Header";
import CertificateView from "../components/CertificateView";
import { selectAllCourses } from "../store/slices/coursesSlice";
import { selectAllCertificates, attachCertificates, saveCourseCertificate, deleteCourseCertificate } from "../store/slices/certificatesSlice";
import { defaultTemplate, textElement } from "../utils/certificateTemplate";
import TemplateUploadButton from "../components/TemplateUploadButton";
import { useApiAction } from "../hooks/useApiAction";
import { selectAllEnrollments } from "../store/slices/enrollmentsSlice";
import { useConfirm } from "../components/ConfirmDialog";
import ModalOverlay from "../components/ModalOverlay";
import { usePageData } from "../hooks/usePageData";
import { loadCertificates } from "../store/loadAppData";

const inputClass = "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brand-600";

// Admins manage every course's certificate; instructors (at
// /trainer/certificates) manage those of the courses they own.

// Create a new certificate (pick any course that doesn't have one yet) or
// edit an existing one, in which case the linked course is fixed.
function CertificateFormModal({ courses, editing, onClose, basePath }) {
  const [run, saving] = useApiAction();
  const navigate = useNavigate();
  const available = courses.filter((c) => !c.certificate);
  const [form, setForm] = useState(() =>
    editing
      ? {
          courseId: editing.id,
          title: editing.certificate.title,
          issuer: editing.certificate.issuer || "",
        }
      : {
          courseId: available[0]?.id || "",
          title: available[0] ? `Certificate of Completion — ${available[0].title}` : "",
          issuer: "Learning & Development",
        }
  );

  // New certificates start from the standard layout or the client's own
  // uploaded design (image or a PDF's first page).
  const [startFrom, setStartFrom] = useState("layout");
  const [orientation, setOrientation] = useState("landscape");
  const [ownTemplate, setOwnTemplate] = useState(null); // { image, pageWidth, pageHeight, pageCount }

  const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const changeCourse = (courseId) => {
    const course = courses.find((c) => c.id === courseId);
    setForm((prev) => ({ ...prev, courseId, title: course ? `Certificate of Completion — ${course.title}` : prev.title }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.courseId || !form.title.trim()) return;
    if (!editing && startFrom === "own" && !ownTemplate) return;
    const { courseId, ...fields } = form;
    // The API requires a template; edits keep the existing design. An own
    // template starts with just the learner's name, ready to position.
    const template =
      startFrom === "own" && ownTemplate
        ? {
            background: {
              color: "#ffffff",
              image: ownTemplate.image,
              pageWidth: ownTemplate.pageWidth,
              pageHeight: ownTemplate.pageHeight,
              border: false,
              fromTemplate: true,
            },
            elements: [textElement({ text: "{{learner_name}}", y: 50, width: 70, fontSize: 40, bold: true, fontFamily: "serif" })],
          }
        : defaultTemplate(fields, orientation);
    const certificate = editing ? fields : { ...fields, template };
    const course = courses.find((c) => c.id === courseId);
    const ok = await run(saveCourseCertificate({ courseId, certificate }), {
      successMessage: editing ? "Certificate updated." : `Certificate created and linked to "${course?.title}".`,
    });
    if (!ok) return;
    onClose();
    if (!editing) navigate(`${basePath}/${courseId}/design`);
  };

  return (
    <ModalOverlay>
      <form onSubmit={handleSubmit} className="max-h-[90vh] w-full max-w-md animate-scale-in overflow-y-auto rounded-2xl bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-stone-900">{editing ? "Edit certificate" : "Create a certificate"}</h2>
          <button type="button" onClick={onClose} className="text-stone-400 hover:text-stone-600">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Linked course</label>
            {editing ? (
              <p className="rounded-lg bg-stone-50 px-3 py-2 text-sm font-medium text-stone-700">{editing.title}</p>
            ) : (
              <select value={form.courseId} onChange={(e) => changeCourse(e.target.value)} className={inputClass} required>
                {available.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            )}
            {!editing && (
              <p className="mt-1 text-[11px] text-stone-400">Learners earn this certificate when they complete the course.</p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Certificate title</label>
            <input value={form.title} onChange={(e) => update("title", e.target.value)} required className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Issued by</label>
            <input
              value={form.issuer}
              onChange={(e) => update("issuer", e.target.value)}
              placeholder="e.g. Learning & Development"
              className={inputClass}
            />
          </div>
          {!editing && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-600">Start from</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ["layout", "AFENET layout"],
                  ["own", "My own template"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setStartFrom(value)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                      startFrom === value ? "border-brand-600 bg-brand-50 text-brand-800" : "border-stone-200 text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {startFrom === "layout" && (
                <div className="mt-2">
                  <label className="mb-1.5 block text-xs font-semibold text-stone-600">Orientation</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ["landscape", "Landscape"],
                      ["portrait", "Portrait"],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setOrientation(value)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          orientation === value ? "border-brand-600 bg-brand-50 text-brand-800" : "border-stone-200 text-stone-600 hover:bg-stone-50"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {startFrom === "own" && (
                <div className="mt-2 space-y-2">
                  <p className="text-[11px] text-stone-500">
                    Upload a finished certificate design as PNG, JPG or PDF. For a PDF, only the first page is used. You'll then place the
                    learner's name, course and date on it in the designer.
                  </p>
                  {ownTemplate && (
                    <img src={ownTemplate.image} alt="Your template" className="max-h-40 w-full rounded-lg border border-stone-200 object-contain" />
                  )}
                  <TemplateUploadButton
                    label={ownTemplate ? "Use a different file" : "Upload template (image or PDF)"}
                    onUploaded={setOwnTemplate}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-brand-300 px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-60"
                  />
                </div>
              )}
              <p className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-[11px] text-brand-800">
                Next you'll open the designer to place fields, signatures and images.
              </p>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-100">
            Cancel
          </button>
          <button type="submit" disabled={saving || (!editing && startFrom === "own" && !ownTemplate)} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60">
            {editing ? "Save changes" : "Create certificate"}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

export default function AdminCertificates({ onMenuClick }) {
  usePageData(loadCertificates);
  const [run] = useApiAction();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const currentUser = useSelector(selectCurrentUser);
  const isTrainer = currentUser.role === "trainer";
  const basePath = isTrainer ? "/trainer/certificates" : "/admin/certificates";
  const allCourses = useSelector(selectAllCourses);
  const certificates = useSelector(selectAllCertificates);
  const courses = useMemo(
    () => attachCertificates(isTrainer ? allCourses.filter((c) => c.createdBy === currentUser.id) : allCourses, certificates),
    [allCourses, certificates, isTrainer, currentUser.id]
  );
  const enrollments = useSelector(selectAllEnrollments);
  const [formState, setFormState] = useState(null); // { editing: course | null }
  const [previewing, setPreviewing] = useState(null);

  const certified = courses.filter((c) => c.certificate);
  const canCreate = courses.some((c) => !c.certificate);

  const removeCertificate = async (course) => {
    const ok = await confirm({
      title: "Remove this certificate?",
      message: `"${course.title}" will no longer award a certificate, and learners won't see it any more.`,
      confirmLabel: "Remove certificate",
      tone: "danger",
    });
    if (!ok) return;
    await run(deleteCourseCertificate({ courseId: course.id }), { successMessage: "Certificate removed." });
  };

  return (
    <div className="flex h-full flex-1 flex-col overflow-y-auto bg-stone-50">
      <Header
        title="Certificates"
        subtitle={
          isTrainer
            ? "Set up the certificates for your courses. Learners earn them on completion."
            : "Create certificates and link them to courses. Learners earn them on completion."
        }
        onMenuClick={onMenuClick}
      />

      <div className="space-y-5 p-4 sm:p-6 lg:p-8">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-stone-500">
            {certified.length} of {courses.length} {isTrainer ? "of your " : ""}courses have a certificate
          </p>
          <button
            onClick={() => setFormState({ editing: null })}
            disabled={!canCreate}
            title={canCreate ? undefined : "Every course already has a certificate"}
            className="flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={14} /> Create certificate
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {certified.map((course) => {
            const earned = enrollments.filter((e) => e.courseId === course.id && e.status === "completed").length;
            return (
              <div key={course.id} className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50">
                    <Award size={20} className="text-brand-700" />
                  </div>
                  <span className="flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                    <Users size={10} /> {earned} earned
                  </span>
                </div>
                <h3 className="text-sm font-bold leading-snug text-stone-900">{course.certificate.title}</h3>
                <p className="mt-1 text-xs text-stone-500">Issued by {course.certificate.issuer}</p>

                <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-stone-50 p-2">
                  <img src={course.thumbnailImage} alt="" className="h-9 w-14 shrink-0 rounded-lg object-cover" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">Linked course</p>
                    <p className="truncate text-xs font-semibold text-stone-800">{course.title}</p>
                  </div>
                </div>

                <div className="mt-auto flex gap-2 pt-4">
                  <button
                    onClick={() => navigate(`${basePath}/${course.id}/design`)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-800"
                  >
                    <Palette size={13} /> Design
                  </button>
                  <button
                    onClick={() => setPreviewing(course)}
                    title="Preview & download"
                    className="rounded-lg border border-stone-200 px-2.5 py-2 text-stone-500 hover:bg-stone-50 hover:text-stone-800"
                  >
                    <Eye size={14} />
                  </button>
                  <button
                    onClick={() => setFormState({ editing: course })}
                    title="Edit title & issuer"
                    className="rounded-lg border border-stone-200 px-2.5 py-2 text-stone-500 hover:bg-stone-50 hover:text-stone-800"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={() => removeCertificate(course)}
                    title="Remove"
                    className="rounded-lg border border-stone-200 px-2.5 py-2 text-stone-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {certified.length === 0 && (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-400">
            {isTrainer && courses.length === 0
              ? "Create a course first, then give it a certificate here."
              : "No certificates yet. Create one and link it to a course."}
          </div>
        )}
      </div>

      {formState && <CertificateFormModal courses={courses} editing={formState.editing} basePath={basePath} onClose={() => setFormState(null)} />}

      {previewing && (
        <CertificateView
          certificate={previewing.certificate}
          learnerName="Ama Boateng"
          courseTitle={previewing.title}
          completedAt={new Date().toISOString()}
          onClose={() => setPreviewing(null)}
        />
      )}
    </div>
  );
}
