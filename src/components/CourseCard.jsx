import React from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { Clock, Users, Layers, Tag } from "lucide-react";
import { selectCurrentUser } from "../store/slices/authSlice";
import CircularProgress from "./CircularProgress";
import { hasStartedCourse } from "../utils/watchProgress";
import StatusBadge from "./StatusBadge";
import { RatingSummary } from "./Stars";

export default function CourseCard({ course, enrollment }) {
  const navigate = useNavigate();
  const currentUser = useSelector(selectCurrentUser);
  // Only learners (or visitors who'll sign up as one) can enroll.
  const canEnroll = !currentUser || currentUser.role === "learner";
  // Progress and "not started / in progress" only mean something to a
  // signed-in learner — visitors browsing the catalog don't see them.
  const showProgress = currentUser?.role === "learner";
  const progress = enrollment?.progress ?? 0;
  // The server says "not-started" until a lesson is completed; once the
  // learner has opened the course, treat it as in progress.
  const serverStatus = enrollment?.status ?? "not-started";
  const started = !!enrollment && serverStatus === "not-started" && (enrollment.progress > 0 || hasStartedCourse(currentUser?.id, course.id));
  const status = started ? "in-progress" : serverStatus;
  const ringColor = progress === 100 ? "#16a34a" : progress > 0 ? "#2563eb" : "#d6d3d1";

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs transition hover:shadow-md">
      <div className="relative h-28">
        <img src={course.thumbnailImage} alt={course.title} className="h-full w-full object-cover" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-2.5">
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-full bg-black/50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white backdrop-blur-xs">
              {course.category}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                course.price > 0 ? "bg-violet-500 text-white" : "bg-emerald-500 text-white"
              }`}
            >
              {course.price > 0 ? `GH₵${course.price}` : "Free"}
            </span>
          </div>
        </div>
        {showProgress && (
          <div className="absolute -bottom-5 left-3 rounded-full bg-white p-0.5 shadow-md">
            <CircularProgress value={progress} size={42} strokeWidth={4} color={ringColor} />
          </div>
        )}
      </div>

      <div className={`flex flex-1 flex-col gap-2 px-4 pb-4 ${showProgress ? "pt-7" : "pt-3.5"}`}>
        <h3 className="text-sm font-bold leading-snug text-stone-900 line-clamp-2">{course.title}</h3>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-400">
          <RatingSummary average={course.averageRating} count={course.ratingsCount} size={11} />
          {/* Topic and student counts aren't in the course list response. */}
          {course.contentStatus === "succeeded" && (
            <span className="flex items-center gap-1">
              <Layers size={11} /> {course.topics.length} Topics
            </span>
          )}
          {course.studentsCount > 0 && (
            <span className="flex items-center gap-1">
              <Users size={11} /> +{course.studentsCount} Students
            </span>
          )}
          <span className="flex items-center gap-1">
            <Tag size={11} /> {course.category}
          </span>
          {course.durationMins > 0 && (
            <span className="flex items-center gap-1">
              <Clock size={11} /> {course.durationMins} min
            </span>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          {showProgress && <StatusBadge status={status} />}
          <button
            onClick={() => navigate(`/course/${course.id}`)}
            className="ml-auto rounded-lg bg-brand-700 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-brand-800"
          >
            {!canEnroll
              ? "View course"
              : !enrollment
              ? course.price > 0
                ? `Enroll — GH₵${course.price}`
                : "Enroll now"
              : status === "completed"
              ? "Review"
              : status === "not-started"
              ? "Start course"
              : "Resume"}
          </button>
        </div>
      </div>
    </div>
  );
}
