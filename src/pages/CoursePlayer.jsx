import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { CheckCircle2, Circle, PlayCircle, FileText, File, HelpCircle, ArrowLeft, ArrowRight, Lock, Tag, Paperclip, Download, Layers, Clock, Award, Eye, Loader2, X, ChevronDown } from "lucide-react";
import { selectCourseById, selectCoursesStatus, fetchCourseContent, fetchCourseOutline } from "../store/slices/coursesSlice";
import { selectCurrentUser } from "../store/slices/authSlice";
import { selectAssignmentsByCourse } from "../store/slices/assignmentsSlice";
import { selectEnrollment, enrollInCourse, completeLesson, fetchEnrollment, saveLessonProgress } from "../store/slices/enrollmentsSlice";
import { useApiAction } from "../hooks/useApiAction";
import ProgressBar from "../components/ProgressBar";
import QuizIntroCard from "../components/QuizIntroCard";
import QuizPreview from "../components/QuizPreview";
import { RichText } from "../components/RichTextEditor";
import { formatFileSize } from "../components/LessonListEditor";
import TopicComments from "../components/TopicComments";
import GuardedVideo from "../components/GuardedVideo";
import ProtectedContent from "../components/ProtectedContent";
import PdfViewer, { DocumentLink, isPdfUrl } from "../components/PdfViewer";
import CourseReviews, { MyCourseRating } from "../components/CourseReviews";
import { RatingSummary, StarRating } from "../components/Stars";
import ModalOverlay from "../components/ModalOverlay";
import { selectMyRating } from "../store/slices/ratingsSlice";
import { fetchQuizAttempts, selectQuizAttempts } from "../store/slices/quizAttemptsSlice";
import { fetchMyCertificates, selectIssuedCertificates } from "../store/slices/certificatesSlice";
import { pushToast } from "../store/slices/uiSlice";
import { COMPLETE_SHARE, markCourseStarted } from "../utils/watchProgress";
import { bunnyEmbedUrl } from "../utils/videoEmbed";
import { quizRoute } from "../utils/quiz";
import { usePageData } from "../hooks/usePageData";
import { loadCoursePage } from "../store/loadAppData";

const LESSON_ICONS = { video: PlayCircle, text: FileText, document: File };
const NO_IDS = [];
const COMPLETE_PCT = Math.round(COMPLETE_SHARE * 100);

// "Next lesson in 3…" after a video ends — goes on its own unless cancelled.
function NextUpCountdown({ title, onGo, onCancel }) {
  const [seconds, setSeconds] = useState(3);
  useEffect(() => {
    if (seconds <= 0) {
      onGo();
      return undefined;
    }
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds]);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm">
      <CheckCircle2 size={18} className="shrink-0 text-emerald-600" />
      <span className="min-w-0 flex-1 text-brand-900">
        Up next: <strong>{title}</strong> in {seconds}…
      </span>
      <button onClick={onGo} className="flex shrink-0 items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800">
        Go now <ArrowRight size={12} />
      </button>
      <button onClick={onCancel} title="Stay on this lesson" className="shrink-0 rounded-lg p-1.5 text-brand-700 hover:bg-brand-100">
        <X size={14} />
      </button>
    </div>
  );
}

export default function CoursePlayer({ onMenuClick }) {
  usePageData(loadCoursePage, { publicPage: true });
  const { courseId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const course = useSelector((state) => selectCourseById(state, courseId));
  const coursesStatus = useSelector(selectCoursesStatus);
  const currentUser = useSelector(selectCurrentUser);
  const [run, busy] = useApiAction();
  const courseLoaded = !!course;

  // Keyed on the user's id: the user record itself refreshes after load.
  const userId = currentUser?.id;
  useEffect(() => {
    if (courseLoaded && userId) dispatch(fetchCourseContent(courseId));
  }, [dispatch, courseId, courseLoaded, userId]);

  // A trainer only sees their live course's content through an open update.
  const topics = course ? course.revision?.topics ?? course.topics : [];
  const enrollment = useSelector((state) => (currentUser ? selectEnrollment(state, currentUser.id, courseId) : undefined));
  const courseAssignments = useSelector((state) => selectAssignmentsByCourse(state, courseId));

  // Which lessons are done only comes with the single-enrollment response.
  const enrollmentId = enrollment?.id;
  useEffect(() => {
    if (enrollmentId) dispatch(fetchEnrollment({ enrollmentId }));
  }, [dispatch, enrollmentId]);

  // Every item in play order: each lesson (followed by its own quiz, if
  // any), each topic's quiz after its lessons, and the course's quiz last.
  const courseQuiz = course?.quiz;
  const items = useMemo(() => {
    const quizItem = (owner, quiz, title, topicId) =>
      quiz?.questions?.length ? [{ id: `${owner.id}__quiz`, kind: "quiz", owner, quiz, title, topicId }] : [];
    return [
      ...topics.flatMap((t) => [
        ...t.lessons.flatMap((l) => [
          { id: l.id, kind: "lesson", title: l.title },
          ...quizItem({ type: "lesson", id: l.id }, l.quiz, "Lesson quiz", t.id),
        ]),
        ...quizItem({ type: "topic", id: t.id }, t.quiz, "Knowledge check", t.id),
      ]),
      ...quizItem({ type: "course", id: courseId }, courseQuiz, "Final quiz", null),
    ];
  }, [topics, courseQuiz, courseId]);
  const completedIds = enrollment?.completedModuleIds ?? NO_IDS;
  // Open at the first unfinished lesson, so learners pick up where they left off.
  const startItemId = useMemo(
    () => (items.find((i) => i.kind === "lesson" && !completedIds.includes(i.id)) ?? items[0])?.id,
    [items, completedIds]
  );
  const [activeItemId, setActiveItemId] = useState(null);
  useEffect(() => {
    if (!activeItemId && startItemId) setActiveItemId(startItemId);
  }, [activeItemId, startItemId]);

  // Video watch state for the guard rails (see GuardedVideo).
  const [watchPct, setWatchPct] = useState({});
  const [eligibleIds, setEligibleIds] = useState([]);
  const [nextUpId, setNextUpId] = useState(null);
  const [autoPlayId, setAutoPlayId] = useState(null);
  // Video lessons being completed: { [lessonId]: Promise<result | null> },
  // and the latest watch snapshot per lesson (to retry with).
  const completing = useRef({});
  const snapshots = useRef({});
  const advancing = useRef(false);
  // "Rate this course" — opens by itself when the learner finishes the course.
  const [ratingOpen, setRatingOpen] = useState(false);
  // Finished during this visit — the server may take a moment to issue the
  // certificate, so the certificate card keeps checking for a while.
  const [justCompleted, setJustCompleted] = useState(false);
  const enrollmentStatus = enrollment?.status;
  const previousStatus = useRef(enrollmentStatus);
  useEffect(() => {
    if (previousStatus.current && previousStatus.current !== "completed" && enrollmentStatus === "completed") {
      setRatingOpen(true);
      setJustCompleted(true);
    }
    previousStatus.current = enrollmentStatus;
  }, [enrollmentStatus]);
  const myRating = useSelector((state) => selectMyRating(state, courseId));

  // Remember that this learner has started the course ("Resume" on cards).
  const startedUserId = currentUser?.id;
  const startedEnrolled = !!enrollment && currentUser?.role === "learner";
  useEffect(() => {
    if (startedEnrolled) markCourseStarted(startedUserId, courseId);
  }, [startedEnrolled, startedUserId, courseId]);

  const { activeTopic, activeLesson, activeQuiz } = useMemo(() => {
    if (!course) return {};
    const quizItem = items.find((i) => i.kind === "quiz" && i.id === activeItemId);
    if (quizItem) return { activeTopic: topics.find((t) => t.id === quizItem.topicId) ?? null, activeLesson: null, activeQuiz: quizItem };
    for (const topic of topics) {
      const lesson = topic.lessons.find((l) => l.id === activeItemId);
      if (lesson) return { activeTopic: topic, activeLesson: lesson, activeQuiz: null };
    }
    return {};
  }, [course, topics, items, activeItemId]);

  // The open quiz's past attempts, from the server.
  const activeQuizOwner = activeQuiz?.owner;
  const quizAttempts = useSelector((state) => selectQuizAttempts(state, activeQuizOwner));
  const loadAttempts = !!activeQuizOwner && currentUser?.role === "learner" && !!enrollment;
  useEffect(() => {
    if (loadAttempts) dispatch(fetchQuizAttempts({ owner: activeQuizOwner }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, loadAttempts, activeQuizOwner?.type, activeQuizOwner?.id]);

  if (!course && (coursesStatus === "idle" || coursesStatus === "loading")) {
    return (
      <div className="flex h-full flex-1 items-center justify-center gap-2 text-sm text-stone-400">
        <Loader2 size={16} className="animate-spin" /> Loading course...
      </div>
    );
  }

  if (!course) {
    return (
      <div className="flex h-full flex-1 items-center justify-center text-sm text-stone-400">
        Course not found. <button className="ml-2 underline" onClick={() => navigate("/catalog")}>Back to catalog</button>
      </div>
    );
  }

  // Courses awaiting (or denied) admin approval aren't public — only an
  // admin, or the trainer who authored it, can open the player to preview
  // it while it's still under review.
  const courseStatus = course.status;
  const canPreviewUnapproved = currentUser?.role === "admin" || (currentUser?.role === "trainer" && course.createdBy === currentUser.id);
  if (courseStatus !== "approved" && !canPreviewUnapproved) {
    return (
      <div className="flex h-full flex-1 items-center justify-center text-sm text-stone-400">
        This course isn't published yet. <button className="ml-2 underline" onClick={() => navigate("/catalog")}>Back to catalog</button>
      </div>
    );
  }

  // Until someone is enrolled they only get the overview (description +
  // topic titles). Only learners can enroll; admins and the course's own
  // trainer can open the full player as a read-only preview.
  const isLearner = currentUser?.role === "learner";
  // Enrolled learners also land here if their course content can't be
  // loaded (it's refused until enrollment is recorded).
  const contentUnavailable = course.contentStatus === "unavailable";
  if ((!enrollment && !canPreviewUnapproved) || (enrollment && contentUnavailable)) {
    return (
      <CourseOverview
        course={course}
        topics={topics}
        currentUser={currentUser}
        enrollment={enrollment}
        enrolling={busy}
        onEnroll={async () => {
          const enrolled = await run(enrollInCourse({ courseId: course.id }), { successMessage: `Enrolled in "${course.title}".` });
          // Content was refused before enrolling — load it now.
          if (enrolled) dispatch(fetchCourseContent(course.id));
        }}
        onBack={() => (window.history.length > 1 ? navigate(-1) : navigate("/catalog"))}
      />
    );
  }

  const learnerMode = isLearner && !!enrollment;
  const isItemComplete = (id) => completedIds.includes(id);

  // Lessons unlock in order: each needs every earlier lesson finished. A
  // topic's quiz opens once the lessons before it are done — quiz results
  // aren't stored server-side, so they don't gate what comes after.
  const isUnlocked = (id) => {
    if (!learnerMode) return true;
    const index = items.findIndex((i) => i.id === id);
    return items.slice(0, index).every((i) => i.kind !== "lesson" || completedIds.includes(i.id));
  };
  const nextItemAfter = (id) => items[items.findIndex((i) => i.id === id) + 1] ?? null;

  // `autoPlay`: arriving by auto-advance or "Next" starts the video.
  const switchItem = (id, { autoPlay = false } = {}) => {
    if (!isUnlocked(id)) {
      setNextUpId(null);
      dispatch(pushToast({ type: "info", message: "Finish the previous lesson first to unlock this one." }));
      return;
    }
    setNextUpId(null);
    setAutoPlayId(autoPlay ? id : null);
    setActiveItemId(id);
  };

  // Progress is recomputed server-side from completed lessons.
  const completeActive = (lesson, successMessage) =>
    run(completeLesson({ enrollmentId: enrollment.id, lessonId: lesson.id }), { successMessage });

  const handleMarkComplete = () => completeActive(activeLesson, `"${activeLesson.title}" marked as complete.`);

  // Watch progress goes to the server as the video plays; failures are
  // retried with the next update.
  const syncProgress = (lesson, snapshot) => {
    snapshots.current[lesson.id] = snapshot;
    if (learnerMode) dispatch(saveLessonProgress({ enrollmentId: enrollment.id, lessonId: lesson.id, progress: snapshot }));
  };

  // Completes a watched video lesson: the server needs the watch progress
  // first (it refuses below 90%). One attempt at a time per lesson; resolves
  // to a truthy value once the lesson is complete.
  const completeVideo = (lesson) => {
    if (!learnerMode || isItemComplete(lesson.id)) return Promise.resolve(true);
    if (!completing.current[lesson.id]) {
      completing.current[lesson.id] = (async () => {
        const snapshot = snapshots.current[lesson.id];
        if (snapshot) await dispatch(saveLessonProgress({ enrollmentId: enrollment.id, lessonId: lesson.id, progress: snapshot }));
        const done = await completeActive(lesson, `"${lesson.title}" completed.`);
        if (!done) delete completing.current[lesson.id];
        return done;
      })();
    }
    return completing.current[lesson.id];
  };

  // Enough of the video watched: complete it right away (green tick).
  const handleEligible = (lesson, snapshot) => {
    setEligibleIds((ids) => (ids.includes(lesson.id) ? ids : [...ids, lesson.id]));
    snapshots.current[lesson.id] = snapshot;
    completeVideo(lesson);
  };

  // After the "Up next" countdown: make sure the finished lesson is
  // recorded as complete, then open the next one. If completing fails the
  // countdown just closes (the error is shown) instead of hanging.
  const advanceFrom = async (lesson) => {
    if (advancing.current) return;
    advancing.current = true;
    try {
      const next = nextItemAfter(lesson.id);
      const wasComplete = isItemComplete(lesson.id);
      const done = await completeVideo(lesson);
      if (!done || !next) {
        setNextUpId(null);
        return;
      }
      // Just completed: this render's lock state predates it, so go straight there.
      if (wasComplete) switchItem(next.id, { autoPlay: true });
      else {
        setNextUpId(null);
        setAutoPlayId(next.id);
        setActiveItemId(next.id);
      }
    } finally {
      advancing.current = false;
    }
  };

  // Video finished: move on if it counts as watched, otherwise say why not.
  const handleVideoEnded = (lesson, share, snapshot) => {
    if (snapshot) snapshots.current[lesson.id] = snapshot;
    const watched = !learnerMode || isItemComplete(lesson.id) || share >= COMPLETE_SHARE;
    if (!watched) {
      dispatch(
        pushToast({
          type: "info",
          message: `Watch at least ${COMPLETE_PCT}% of this video to complete it — you've watched ${Math.floor(share * 100)}%.`,
        })
      );
      return;
    }
    completeVideo(lesson);
    const next = nextItemAfter(lesson.id);
    if (next) setNextUpId(next.id);
    else if (learnerMode) dispatch(pushToast({ type: "success", message: "That's the last lesson in this course — well done!" }));
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-stone-50 lg:flex-row">
      {ratingOpen && learnerMode && (
        <ModalOverlay>
          <div className="w-full max-w-md animate-scale-in rounded-2xl bg-white p-6">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-stone-900">Rate “{course.title}”</h2>
                {enrollment?.status === "completed" && <p className="text-xs text-stone-500">You've completed this course — well done!</p>}
              </div>
              <button onClick={() => setRatingOpen(false)} className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-600">
                <X size={16} />
              </button>
            </div>
            {enrollment?.status === "completed" && <CourseCertificate courseId={course.id} justCompleted={justCompleted} className="mb-4" />}
            <MyCourseRating courseId={course.id} compact />
          </div>
        </ModalOverlay>
      )}
      {/* Topic/lesson list */}
      <aside className="flex max-h-64 w-full shrink-0 flex-col overflow-y-auto border-b border-stone-200 bg-white p-4 lg:h-full lg:max-h-none lg:min-h-0 lg:w-80 lg:border-b-0 lg:border-r">
        <button onClick={() => navigate(-1)} className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-700">
          <ArrowLeft size={14} /> Back
        </button>
        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">{course.category}</span>
        <h2 className="mb-3 text-base font-bold text-stone-900 leading-snug">{course.title}</h2>
        {courseStatus !== "approved" ? (
          <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] font-semibold text-amber-800">
            Preview only —{" "}
            {courseStatus === "draft" ? "still a draft" : courseStatus === "pending" ? "awaiting admin approval" : "denied by an admin"}, not
            visible to learners yet.
          </p>
        ) : (
          !isLearner && (
            <p className="mb-3 flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[10px] font-semibold text-stone-600">
              <Eye size={12} className="shrink-0" /> Preview mode — only learners enroll and track progress.
            </p>
          )
        )}
        {isLearner && (
          <>
            <ProgressBar value={enrollment?.progress ?? 0} />
            <p className="mb-4 mt-1.5 text-[11px] text-stone-400">{enrollment?.progress ?? 0}% complete</p>
            {enrollment?.status === "completed" && (
              <button
                onClick={() => setRatingOpen(true)}
                className="mb-4 flex w-full items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                {myRating ? (
                  <>
                    <span>Your rating</span>
                    <StarRating value={myRating.rating} size={13} />
                  </>
                ) : (
                  <>
                    <span>Course complete — rate it</span>
                    <StarRating value={0} size={13} />
                  </>
                )}
              </button>
            )}
            {enrollment?.status === "completed" && !ratingOpen && (
              <CourseCertificate courseId={course.id} justCompleted={justCompleted} className="mb-4" />
            )}
          </>
        )}

        <div className="space-y-3">
          {course.contentStatus === "loading" && (
            <p className="flex items-center gap-1.5 px-1 text-xs text-stone-400">
              <Loader2 size={13} className="animate-spin" /> Loading content...
            </p>
          )}
          {course.contentStatus === "succeeded" && topics.length === 0 && (
            <p className="px-1 text-xs text-stone-400">
              {course.status === "approved" && course.createdBy === currentUser?.id
                ? "Start an update from the course page to see and edit this live course's content."
                : "No topics yet."}
            </p>
          )}
          {topics.map((topic) => (
            <div key={topic.id}>
              <p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wider text-stone-400">{topic.title}</p>
              <div className="space-y-1">
                {items
                  .filter((item) => (item.kind === "quiz" ? item.topicId === topic.id : topic.lessons.some((l) => l.id === item.id)))
                  .map((item) => {
                    const lesson = item.kind === "lesson" ? topic.lessons.find((l) => l.id === item.id) : null;
                    const Icon = lesson ? LESSON_ICONS[lesson.type] || FileText : HelpCircle;
                    const done = isItemComplete(item.id);
                    const active = item.id === activeItemId;
                    const locked = !isUnlocked(item.id);
                    return (
                      <button
                        key={item.id}
                        onClick={() => switchItem(item.id)}
                        title={locked ? "Finish the previous lesson to unlock" : undefined}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs transition ${
                          lesson ? "" : "pl-5"
                        } ${
                          active
                            ? "bg-brand-50 text-brand-800 font-semibold"
                            : locked
                            ? "cursor-not-allowed text-stone-400"
                            : "text-stone-600 hover:bg-stone-50"
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
                        ) : locked ? (
                          <Lock size={14} className="shrink-0 text-stone-300" />
                        ) : (
                          <Circle size={15} className="shrink-0 text-stone-300" />
                        )}
                        <Icon size={13} className="shrink-0 text-stone-400" />
                        <span className="flex-1">{item.title}</span>
                        {lesson && <span className="text-[10px] text-stone-400">{lesson.durationMins}m</span>}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}

          {items
            .filter((item) => item.owner?.type === "course")
            .map((item) => {
              const locked = !isUnlocked(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => switchItem(item.id)}
                  title={locked ? "Finish all the lessons to unlock the final quiz" : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs transition ${
                    item.id === activeItemId
                      ? "border-brand-300 bg-brand-50 font-semibold text-brand-800"
                      : locked
                      ? "cursor-not-allowed border-stone-200 text-stone-400"
                      : "border-stone-200 text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  {locked ? <Lock size={14} className="shrink-0 text-stone-300" /> : <Award size={15} className="shrink-0 text-brand-700" />}
                  <span className="flex-1">Final quiz</span>
                </button>
              );
            })}

          {courseAssignments.length > 0 && (
            <button
              onClick={() => navigate("/assignments")}
              className="flex w-full items-center gap-2.5 rounded-lg border border-stone-200 px-3 py-2.5 text-left text-xs text-stone-600 transition hover:bg-stone-50"
            >
              <FileText size={15} className="shrink-0 text-brand-700" />
              <span className="flex-1">
                {courseAssignments.length} assignment{courseAssignments.length === 1 ? "" : "s"}
              </span>
              <span className="text-[10px] font-semibold text-brand-700">{isLearner ? "Submit" : "Manage"}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Content area */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        {activeLesson && (
          // Videos get a wide column; reading stays at a comfortable line length.
          <div className={`mx-auto space-y-5 ${activeLesson.type === "video" ? "max-w-6xl" : "max-w-3xl"}`}>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                {activeLesson.type === "video" ? "Video" : activeLesson.type === "document" ? "Document" : "Reading"}
              </span>
              <h1 className="text-xl font-bold text-stone-900">{activeLesson.title}</h1>
              {activeLesson.description && <p className="mt-1 text-sm text-stone-500">{activeLesson.description}</p>}
            </div>

            {nextUpId && nextItemAfter(activeLesson.id)?.id === nextUpId && (
              <NextUpCountdown
                title={nextItemAfter(activeLesson.id).title}
                onGo={() => advanceFrom(activeLesson)}
                onCancel={() => setNextUpId(null)}
              />
            )}

            {activeLesson.type === "video" ? (
              activeLesson.videoUrl ? (
                <GuardedVideo
                  key={activeLesson.id}
                  autoPlay={autoPlayId === activeLesson.id}
                  src={activeLesson.videoUrl}
                  userId={currentUser?.id}
                  lessonId={activeLesson.id}
                  guard={learnerMode && !isItemComplete(activeLesson.id)}
                  onProgress={(pct) => setWatchPct((prev) => ({ ...prev, [activeLesson.id]: pct }))}
                  serverProgress={enrollment?.watchProgress?.[activeLesson.id]}
                  onSync={(snapshot) => syncProgress(activeLesson, snapshot)}
                  onEligible={(snapshot) => handleEligible(activeLesson, snapshot)}
                  onEnded={(share, snapshot) => handleVideoEnded(activeLesson, share, snapshot)}
                />
              ) : (
                <div className="flex aspect-video items-center justify-center rounded-xl bg-stone-900">
                  <PlayCircle size={56} className="text-white/70" />
                </div>
              )
            ) : activeLesson.type === "document" ? (
              activeLesson.fileUrl ? (
                isPdfUrl(activeLesson.fileUrl) ? (
                  <PdfViewer key={activeLesson.id} url={activeLesson.fileUrl} />
                ) : (
                  <DocumentLink url={activeLesson.fileUrl} />
                )
              ) : (
                <div className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-sm text-stone-400">
                  No document has been attached to this lesson yet.
                </div>
              )
            ) : activeLesson.body ? (
              <ProtectedContent noCopy className="rounded-xl border border-stone-200 bg-white p-6">
                <RichText html={activeLesson.body} className="text-sm leading-relaxed text-stone-600" />
              </ProtectedContent>
            ) : (
              <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm leading-relaxed text-stone-600">
                Placeholder reading content for "{activeLesson.title}" goes here — this is where the real
                article, PDF viewer, or embedded document would render.
              </div>
            )}

            {activeLesson.resources?.length > 0 && (
              <div className="rounded-xl border border-stone-200 bg-white p-4">
                <h2 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-400">
                  <Paperclip size={12} /> Resources
                </h2>
                <ul className="space-y-1.5">
                  {activeLesson.resources.map((r, i) => (
                    <li key={`${r.url}-${i}`}>
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        download={r.name}
                        className="flex items-center gap-2 rounded-lg bg-stone-50 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-brand-50 hover:text-brand-800"
                      >
                        <Download size={13} className="shrink-0 text-brand-700" />
                        <span className="flex-1 truncate">{r.name}</span>
                        {r.size > 0 && <span className="shrink-0 text-[10px] text-stone-400">{formatFileSize(r.size)}</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {learnerMode && (() => {
              const done = isItemComplete(activeLesson.id);
              // Videos complete by watching — no button until they're done.
              // Other lessons are marked complete by hand.
              const watchGated = activeLesson.type === "video" && !!activeLesson.videoUrl;
              const next = nextItemAfter(activeLesson.id);
              if (watchGated && !done) return null;
              return (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleMarkComplete}
                    disabled={busy || done}
                    className="flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {done && <CheckCircle2 size={15} />}
                    {done ? "Completed" : "Mark as complete"}
                  </button>
                  {done && next && (
                    <button
                      onClick={() => switchItem(next.id, { autoPlay: true })}
                      className="flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      Next: {next.title} <ArrowRight size={14} />
                    </button>
                  )}
                </div>
              );
            })()}

            {activeTopic && <TopicComments courseId={course.id} topicId={activeTopic.id} />}
          </div>
        )}

        {activeQuiz && (
          <div className="mx-auto max-w-2xl space-y-5">
            {isLearner ? (
              <QuizIntroCard
                quiz={activeQuiz.quiz}
                attempts={quizAttempts}
                heading={activeQuiz.quiz.title || activeQuiz.title}
                subheading={activeQuiz.owner.type === "course" ? course.title : activeQuiz.owner.type === "topic" ? activeTopic?.title : items.find((i) => i.id === activeQuiz.owner.id)?.title}
                onStart={() => navigate(quizRoute(course.id, activeQuiz.owner))}
              />
            ) : (
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">Quiz preview · answers shown</span>
                <h1 className="mb-4 text-xl font-bold text-stone-900">{activeQuiz.quiz.title || activeQuiz.title}</h1>
                <QuizPreview quiz={activeQuiz.quiz} />
              </div>
            )}
            {activeTopic && <TopicComments courseId={course.id} topicId={activeTopic.id} />}
          </div>
        )}
      </div>
    </div>
  );
}

// Pre-enrollment view: description and topic titles only — no lessons,
// videos, quizzes or assignments. Anyone can see it; only learners get an
// Enroll button. Enrolled learners see it too while the course's materials
// can't be loaded from the server.
// The learner's certificate for a course they've completed. The server issues
// it (and renders its PDF) after completion, possibly a little later, so the
// issued list is re-fetched every few seconds until the PDF is there — a few
// tries right after finishing, one fresh look for a course finished earlier.
// Learners can't tell whether a course awards a certificate, so nothing is
// shown when none turns up.
const CERT_RETRY_MS = 5000;
const CERT_TRIES = 6;

function CourseCertificate({ courseId, justCompleted, className = "" }) {
  const dispatch = useDispatch();
  const certificate = useSelector((state) => selectIssuedCertificates(state).find((c) => c.courseId === courseId));
  const issued = !!certificate;
  const ready = !!certificate?.pdfUrl;
  const [checking, setChecking] = useState(!ready);

  useEffect(() => {
    if (ready) {
      setChecking(false);
      return undefined;
    }
    const tries = justCompleted || issued ? CERT_TRIES : 1;
    let cancelled = false;
    let timer;
    setChecking(true);
    const attempt = async (n) => {
      await dispatch(fetchMyCertificates());
      if (cancelled) return;
      if (n + 1 < tries) timer = setTimeout(() => attempt(n + 1), CERT_RETRY_MS);
      else setChecking(false);
    };
    attempt(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dispatch, courseId, justCompleted, issued, ready]);

  if (!issued && !(checking && justCompleted)) return null;

  return (
    <div className={`rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 ${className}`}>
      <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
        <Award size={14} className="shrink-0" /> {issued ? "Certificate earned" : "Checking for your certificate..."}
      </p>
      {ready ? (
        <a
          href={certificate.pdfUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-800"
        >
          <Download size={13} /> Download certificate
        </a>
      ) : issued ? (
        <p className="mt-1 flex items-center gap-1.5 text-[11px] text-amber-800">
          {checking ? (
            <>
              <Loader2 size={12} className="animate-spin" /> Preparing your certificate...
            </>
          ) : (
            "Your certificate is being prepared — download it from My Certificates soon."
          )}
        </p>
      ) : null}
      {issued && (
        <Link to="/certificates" className="mt-1.5 block text-center text-[11px] font-semibold text-amber-900 hover:underline">
          View in My Certificates
        </Link>
      )}
    </div>
  );
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// One topic in the pre-enrollment curriculum: a header that opens with a
// smooth height animation to show its description and lesson titles.
function CurriculumTopic({ topic, index, open, onToggle }) {
  const lessons = topic.lessons || [];
  const count = topic.lessonsCount ?? (topic.lessons ? lessons.length : null);
  const minutes = lessons.reduce((sum, l) => sum + (l.durationMins || 0), 0);
  const expandable = lessons.length > 0 || !!topic.description;

  return (
    <li className={`overflow-hidden rounded-xl border transition-colors duration-200 ${open ? "border-brand-200 bg-brand-50/30" : "border-stone-200 bg-white"}`}>
      <button
        type="button"
        onClick={expandable ? onToggle : undefined}
        aria-expanded={expandable ? open : undefined}
        className={`flex w-full items-center gap-3 px-4 py-3.5 text-left ${expandable ? "cursor-pointer hover:bg-stone-50/80" : "cursor-default"}`}
      >
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-colors duration-200 ${
            open ? "bg-brand-700 text-white" : "bg-brand-50 text-brand-700"
          }`}
        >
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-snug text-stone-800">{topic.title}</span>
          {(count !== null || minutes > 0) && (
            <span className="mt-0.5 block text-[11px] text-stone-400">
              {[count !== null && plural(count, "lesson"), minutes > 0 && `${minutes} min`].filter(Boolean).join(" · ")}
            </span>
          )}
        </span>
        {expandable && (
          <ChevronDown size={16} className={`shrink-0 text-stone-400 transition-transform duration-300 ${open ? "rotate-180 text-brand-700" : ""}`} />
        )}
      </button>

      {expandable && (
        <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
          <div className="min-h-0 overflow-hidden">
            <div className={`border-t border-stone-100 px-4 pb-3 pt-2.5 transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}>
              {topic.description && <p className="mb-2 text-xs leading-relaxed text-stone-500">{topic.description}</p>}
              {lessons.length > 0 && (
                <ul className="space-y-1">
                  {lessons.map((lesson) => {
                    const Icon = LESSON_ICONS[lesson.type] || PlayCircle;
                    return (
                      <li key={lesson.id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs text-stone-600 hover:bg-white">
                        <Icon size={14} className="shrink-0 text-brand-600/70" />
                        <span className="min-w-0 flex-1 truncate">{lesson.title}</span>
                        {lesson.durationMins > 0 && <span className="shrink-0 text-[11px] text-stone-400">{lesson.durationMins} min</span>}
                        <Lock size={11} className="shrink-0 text-stone-300" />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

function CourseOverview({ course, topics: contentTopics, currentUser, enrollment, enrolling, onEnroll, onBack }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const goTo = (tab) => navigate("/login", { state: { from: `/course/${course.id}`, tab } });
  const handleEnroll = () => onEnroll();
  // What the course covers, before enrolling: the curriculum outline from
  // the course detail (topic titles and lesson counts). Loaded content, when
  // there is any, has the same topics.
  useEffect(() => {
    dispatch(fetchCourseOutline(course.id));
  }, [dispatch, course.id]);
  const topics = contentTopics.length ? contentTopics : course.outline ?? [];
  const topicsKnown = course.contentStatus === "succeeded" || course.outline !== undefined;
  const [openTopics, setOpenTopics] = useState(() => new Set());
  const toggleTopic = (id) =>
    setOpenTopics((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const expandableIds = topics.filter((t) => t.lessons?.length || t.description).map((t) => t.id);
  const allOpen = expandableIds.length > 0 && expandableIds.every((id) => openTopics.has(id));
  const totalLessons = topics.reduce((sum, t) => sum + (t.lessonsCount ?? t.lessons?.length ?? 0), 0);
  const totalMinutes = topics.reduce((sum, t) => sum + (t.lessons || []).reduce((m, l) => m + (l.durationMins || 0), 0), 0);

  return (
    <div className="h-full min-h-0 flex-1 overflow-y-auto bg-stone-50">
      <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8">
        <button onClick={onBack} className="mb-4 flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-700">
          <ArrowLeft size={14} /> Back
        </button>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
              {course.demoVideoUrl && bunnyEmbedUrl(course.demoVideoUrl) ? (
                <ProtectedContent className="relative aspect-video w-full bg-stone-900">
                  <iframe
                    src={bunnyEmbedUrl(course.demoVideoUrl)}
                    title={`${course.title} preview`}
                    allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    className="absolute inset-0 h-full w-full border-0"
                  />
                </ProtectedContent>
              ) : course.demoVideoUrl ? (
                <ProtectedContent>
                  <video
                    controls
                    controlsList="nodownload"
                    disablePictureInPicture
                    poster={course.thumbnailImage}
                    className="aspect-video w-full bg-stone-900"
                  >
                    <source src={course.demoVideoUrl} />
                  </video>
                </ProtectedContent>
              ) : (
                <img src={course.thumbnailImage} alt={course.title} className="h-48 w-full object-cover sm:h-60" />
              )}
              <div className="p-5 sm:p-6">
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-700">{course.category}</span>
                <h1 className="mt-1 text-xl font-bold text-stone-900 sm:text-2xl">{course.title}</h1>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-stone-500">
                  <RatingSummary average={course.averageRating} count={course.ratingsCount} size={13} />
                  {topicsKnown && (
                    <span className="flex items-center gap-1">
                      <Layers size={13} /> {topics.length} {topics.length === 1 ? "topic" : "topics"}
                    </span>
                  )}
                  {course.durationMins > 0 && (
                    <span className="flex items-center gap-1">
                      <Clock size={13} /> {course.durationMins} min
                    </span>
                  )}
                  {course.certificate && (
                    <span className="flex items-center gap-1">
                      <Award size={13} /> Certificate on completion
                    </span>
                  )}
                </div>
                <h2 className="mt-5 text-sm font-bold text-stone-800">About this course</h2>
                {course.description ? (
                  <RichText html={course.description} className="mt-1.5 text-sm leading-relaxed text-stone-600" />
                ) : (
                  <p className="mt-1.5 text-sm text-stone-400">No description has been added for this course yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-stone-900">Course curriculum</h2>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {enrollment
                      ? "You're enrolled, but the course materials couldn't be loaded. Refresh the page to try again."
                      : topics.length
                      ? [plural(topics.length, "topic"), totalLessons > 0 && plural(totalLessons, "lesson"), totalMinutes > 0 && `${totalMinutes} min total`]
                          .filter(Boolean)
                          .join(" · ")
                      : "Enroll to unlock the course materials."}
                  </p>
                </div>
                {expandableIds.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setOpenTopics(allOpen ? new Set() : new Set(expandableIds))}
                    className="text-xs font-semibold text-brand-700 hover:text-brand-800 hover:underline"
                  >
                    {allOpen ? "Collapse all" : "Expand all"}
                  </button>
                )}
              </div>

              {topics.length > 0 ? (
                <>
                  <ol className="mt-4 space-y-2">
                    {topics.map((topic, i) => (
                      <CurriculumTopic key={topic.id} topic={topic} index={i} open={openTopics.has(topic.id)} onToggle={() => toggleTopic(topic.id)} />
                    ))}
                  </ol>
                  {!enrollment && (
                    <p className="mt-3 flex items-center gap-1.5 text-[11px] text-stone-400">
                      <Lock size={11} /> Enroll to unlock the lessons.
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-4 rounded-xl border border-dashed border-stone-200 px-4 py-5 text-center text-xs text-stone-400">
                  {/* Topic lists aren't public — only say "coming soon" when we actually know there are none. */}
                  {topicsKnown ? "Topics are coming soon." : "The topic list isn't shown before you enroll."}
                </p>
              )}
            </div>

            <CourseReviews course={course} enrollment={enrollment} currentUser={currentUser} />
          </div>

          <div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5 lg:sticky lg:top-0">
              <p className="flex items-center gap-1.5 text-2xl font-extrabold text-stone-900">
                {course.price > 0 ? (
                  <>
                    <Tag size={18} className="text-brand-700" /> GH₵{course.price}
                  </>
                ) : (
                  "Free"
                )}
              </p>

              {!currentUser ? (
                <>
                  <p className="mt-1.5 text-xs text-stone-500">Create a free learner account or log in to enroll.</p>
                  <div className="mt-4 flex flex-col gap-2">
                    <button onClick={() => goTo("signup")} className="w-full rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800">
                      Sign up to enroll
                    </button>
                    <button onClick={() => goTo("login")} className="w-full rounded-lg border border-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50">
                      Log in
                    </button>
                  </div>
                </>
              ) : currentUser.role === "learner" && enrollment ? (
                <p className="mt-3 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 size={14} /> You're enrolled · {enrollment.progress}% complete
                </p>
              ) : currentUser.role === "learner" ? (
                <>
                  <button
                    onClick={handleEnroll}
                    disabled={enrolling}
                    className="mt-4 w-full rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {enrolling ? "Enrolling..." : course.price > 0 ? "Enroll & pay (demo)" : "Enroll for free"}
                  </button>
                  {course.price > 0 && <p className="mt-2 text-[11px] text-stone-400">Demo only — no real payment is processed.</p>}
                </>
              ) : (
                <p className="mt-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2.5 text-xs text-stone-600">
                  Only learner accounts can enroll in courses.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
