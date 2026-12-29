
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import AppShell from "@/components/app-shell";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activity";
import {
  Search,
  ClipboardList,
  RefreshCw,
  AlertCircle,
  Plus,
  X,
  Pencil,
  Trash2,
  Loader2,
  CheckCircle2,
} from "lucide-react";

type Student = {
  StdID: string;
  StdName: string;
};

type Offering = {
  OfferNo: string;
  CrsNo: string;
  OffSemester: string;
  OffYear: number;
};

type Course = {
  CrsNo: string;
  CrsTitle: string;
};

type Enrollment = {
  OfferNo: string;
  StdID: string;
  EnrGrade: number | null;
  Student?: Student | null;
  Offering?: Offering | null;
  Course?: Course | null;
};

type EnrollmentForm = {
  OfferNo: string;
  StdID: string;
  EnrGrade: string;
};

const emptyForm: EnrollmentForm = {
  OfferNo: "",
  StdID: "",
  EnrGrade: "",
};

// Fetch all Enrollment records in batches of 1,000
async function fetchAllEnrollments(): Promise<Enrollment[]> {
  const pageSize = 1000;
  let from = 0;
  const allData: Enrollment[] = [];

  while (true) {
    const { data, error } = await supabase
      .from("Enrollment")
      .select("OfferNo, StdID, EnrGrade")
      .order("OfferNo", { ascending: true })
      .order("StdID", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      throw error;
    }

    const rows = (data ?? []) as Enrollment[];
    allData.push(...rows);

    if (rows.length < pageSize) {
      break;
    }

    from += pageSize;
  }

  return allData;
}

export default function EnrollmentsPage() {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingEnrollment, setEditingEnrollment] = useState<{
    OfferNo: string;
    StdID: string;
  } | null>(null);

  const [form, setForm] = useState<EnrollmentForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setError("");

    try {
      const [
        enrollmentRows,
        studentResult,
        offeringResult,
        courseResult,
      ] = await Promise.all([
        fetchAllEnrollments(),

        supabase
          .from("Student")
          .select("StdID, StdName")
          .order("StdName", { ascending: true }),

        supabase
          .from("Offering")
          .select("OfferNo, CrsNo, OffSemester, OffYear")
          .order("OfferNo", { ascending: true }),

        supabase
          .from("Course")
          .select("CrsNo, CrsTitle")
          .order("CrsTitle", { ascending: true }),
      ]);

      if (studentResult.error) {
        throw new Error(studentResult.error.message);
      }

      if (offeringResult.error) {
        throw new Error(offeringResult.error.message);
      }

      if (courseResult.error) {
        throw new Error(courseResult.error.message);
      }

      const studentRows = (studentResult.data ?? []) as Student[];
      const offeringRows = (offeringResult.data ?? []) as Offering[];
      const courseRows = (courseResult.data ?? []) as Course[];

      const rowsWithRelations = enrollmentRows.map((enrollment) => {
        const offering =
          offeringRows.find(
            (item) => item.OfferNo === enrollment.OfferNo,
          ) ?? null;

        return {
          ...enrollment,

          Student:
            studentRows.find(
              (item) => item.StdID === enrollment.StdID,
            ) ?? null,

          Offering: offering,

          Course: offering
            ? courseRows.find(
                (item) => item.CrsNo === offering.CrsNo,
              ) ?? null
            : null,
        };
      });

      setEnrollments(rowsWithRelations);
      setStudents(studentRows);
      setOfferings(offeringRows);
      setCourses(courseRows);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load enrollment data.",
      );

      setEnrollments([]);
      setStudents([]);
      setOfferings([]);
      setCourses([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredEnrollments = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return enrollments;

    return enrollments.filter((enrollment) => {
      const studentName = enrollment.Student?.StdName ?? "";
      const courseTitle = enrollment.Course?.CrsTitle ?? "";
      const courseNo = enrollment.Offering?.CrsNo ?? "";
      const semester = enrollment.Offering?.OffSemester ?? "";
      const year = enrollment.Offering?.OffYear ?? "";

      return (
        enrollment.StdID.toLowerCase().includes(keyword) ||
        studentName.toLowerCase().includes(keyword) ||
        enrollment.OfferNo.toLowerCase().includes(keyword) ||
        courseNo.toLowerCase().includes(keyword) ||
        courseTitle.toLowerCase().includes(keyword) ||
        String(semester).toLowerCase().includes(keyword) ||
        String(year).includes(keyword) ||
        String(enrollment.EnrGrade ?? "").includes(keyword)
      );
    });
  }, [enrollments, search]);

  const openAddForm = () => {
    setEditingEnrollment(null);
    setForm(emptyForm);
    setFormError("");
    setShowForm(true);
  };

  const openEditForm = (enrollment: Enrollment) => {
    setEditingEnrollment({
      OfferNo: enrollment.OfferNo,
      StdID: enrollment.StdID,
    });

    setForm({
      OfferNo: enrollment.OfferNo,
      StdID: enrollment.StdID,
      EnrGrade:
        enrollment.EnrGrade === null
          ? ""
          : String(enrollment.EnrGrade),
    });

    setFormError("");
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;

    setShowForm(false);
    setEditingEnrollment(null);
    setForm(emptyForm);
    setFormError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    setSuccessMessage("");

    if (!form.OfferNo || !form.StdID) {
      setFormError("Please select both a student and an offering.");
      return;
    }

    let grade: number | null = null;

    if (form.EnrGrade.trim() !== "") {
      grade = Number(form.EnrGrade);

      if (!Number.isFinite(grade) || grade < 0 || grade > 4) {
        setFormError("Grade must be between 0 and 4.");
        return;
      }
    }

    const wasEditing = editingEnrollment !== null;

    // Preserve the original composite primary key for locating the row.
    const oldOfferNo = editingEnrollment?.OfferNo ?? "";
    const oldStdID = editingEnrollment?.StdID ?? "";

    // The new composite key is used for the updated record and activity log.
    const newOfferNo = form.OfferNo;
    const newStdID = form.StdID;

    const activityRecordId = `${newOfferNo} - ${newStdID}`;

    const keyChanged =
      wasEditing &&
      (oldOfferNo !== newOfferNo || oldStdID !== newStdID);

    setSaving(true);

    try {
      const result = wasEditing
        ? await supabase
            .from("Enrollment")
            .update({
              OfferNo: newOfferNo,
              StdID: newStdID,
              EnrGrade: grade,
            })
            .eq("OfferNo", oldOfferNo)
            .eq("StdID", oldStdID)
        : await supabase.from("Enrollment").insert([
            {
              OfferNo: newOfferNo,
              StdID: newStdID,
              EnrGrade: grade,
            },
          ]);

      if (result.error) {
        setFormError(result.error.message);
        return;
      }

      await logActivity({
        action: wasEditing ? "Updated" : "Added",
        entityType: "Enrollment",
        recordId: activityRecordId,
        description: wasEditing
          ? keyChanged
            ? `Updated enrollment key from ${oldOfferNo} - ${oldStdID} to ${newOfferNo} - ${newStdID}`
            : `Updated enrollment grade for student ${newStdID} in offering ${newOfferNo}`
          : `Enrolled student ${newStdID} in offering ${newOfferNo}`,
      });

      setSuccessMessage(
        wasEditing
          ? "Enrollment updated successfully."
          : "Student enrolled successfully.",
      );

      setShowForm(false);
      setEditingEnrollment(null);
      setForm(emptyForm);

      await fetchData();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Unable to save enrollment.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (enrollment: Enrollment) => {
    const confirmed = window.confirm(
      `Remove student "${enrollment.StdID}" from offering "${enrollment.OfferNo}"?`,
    );

    if (!confirmed) return;

    setError("");
    setSuccessMessage("");

    try {
      const { error: deleteError } = await supabase
        .from("Enrollment")
        .delete()
        .eq("OfferNo", enrollment.OfferNo)
        .eq("StdID", enrollment.StdID);

      if (deleteError) {
        setError(deleteError.message);
        return;
      }

      await logActivity({
        action: "Deleted",
        entityType: "Enrollment",
        recordId: `${enrollment.OfferNo} - ${enrollment.StdID}`,
        description: `Removed student ${enrollment.StdID} from offering ${enrollment.OfferNo}`,
      });

      setSuccessMessage("Enrollment deleted successfully.");

      await fetchData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete enrollment.",
      );
    }
  };

  return (
    <AppShell title="Enrollments">
      <div className="min-h-screen min-w-0 bg-[#f6f8fb] p-4 sm:p-6 lg:p-8">
        <div className="mx-auto w-full min-w-0 max-w-[1400px] space-y-6">

          {/* Page heading */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-bold text-[#1f2e40] sm:text-2xl">
                Enrollment Management
              </h1>
              <p className="mt-1 text-sm text-[#6e7d91]">
                Manage student course registrations and grades.
              </p>
            </div>

            <button
              onClick={openAddForm}
              className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#3670b0] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2d6098]"
            >
              <Plus size={18} />
              Add Enrollment
            </button>
          </div>

          {/* Statistics */}
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-[#6e7d91]">
                    Total Enrollments
                  </p>

                  {loading ? (
                    <div className="mt-3 h-7 w-20 animate-pulse rounded bg-gray-100" />
                  ) : error ? (
                    <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                      —
                    </p>
                  ) : (
                    <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                      {enrollments.length.toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="shrink-0 rounded-lg bg-blue-50 p-3 text-[#3670b0]">
                  <ClipboardList size={23} />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-[#6e7d91]">
                    Matching Enrollments
                  </p>

                  {loading ? (
                    <div className="mt-3 h-7 w-20 animate-pulse rounded bg-gray-100" />
                  ) : error ? (
                    <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                      —
                    </p>
                  ) : (
                    <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                      {filteredEnrollments.length.toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="shrink-0 rounded-lg bg-blue-50 p-3 text-[#3670b0]">
                  <Search size={23} />
                </div>
              </div>
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />

              <span className="min-w-0 flex-1 break-words">
                {error}
              </span>

              <button
                onClick={() => setError("")}
                className="shrink-0 rounded p-1 hover:bg-red-100"
                aria-label="Dismiss error"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Success message */}
          {successMessage && (
            <div className="flex items-start gap-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" />

              <span className="min-w-0 flex-1">
                {successMessage}
              </span>

              <button
                onClick={() => setSuccessMessage("")}
                className="shrink-0 rounded p-1 hover:bg-green-100"
                aria-label="Dismiss success message"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Enrollment table */}
          <div className="w-full min-w-0 overflow-hidden rounded-xl border border-[#e3e8f0] bg-white">
            <div className="flex flex-col gap-4 border-b border-[#e3e8f0] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <h2 className="font-semibold text-[#1f2e40]">
                  Enrollment List
                </h2>

                <p className="mt-1 text-sm text-[#6e7d91]">
                  View students registered in each course offering.
                </p>
              </div>

              <div className="flex w-full min-w-0 gap-2 lg:w-auto">
                <div className="relative min-w-0 flex-1 lg:w-72 lg:flex-none">
                  <Search
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8a97a8]"
                  />

                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search enrollments..."
                    className="w-full rounded-lg border border-[#e3e8f0] py-2.5 pl-9 pr-3 text-sm text-[#1f2e40] outline-none transition focus:border-[#3670b0]"
                  />
                </div>

                <button
                  onClick={fetchData}
                  disabled={loading}
                  title="Refresh"
                  aria-label="Refresh enrollments"
                  className="shrink-0 rounded-lg border border-[#e3e8f0] px-3 text-[#6e7d91] transition hover:bg-gray-50 disabled:opacity-50"
                >
                  <RefreshCw
                    size={17}
                    className={loading ? "animate-spin" : ""}
                  />
                </button>
              </div>
            </div>

            {/* Scrollable table */}
            <div
              className="w-full min-w-0 max-w-full overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label="Enrollments table. Scroll horizontally to see all columns."
            >
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-[#f8fafc] text-xs uppercase text-[#6e7d91]">
                  <tr>
                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Student ID
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Student Name
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Offering ID
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Course
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Semester
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Grade
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 text-center font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#edf0f4]">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center">
                        <div className="flex items-center justify-center gap-2 text-sm text-[#6e7d91]">
                          <Loader2
                            size={18}
                            className="animate-spin text-[#3670b0]"
                          />
                          Loading enrollments...
                        </div>
                      </td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-12 text-center text-sm text-[#6e7d91]"
                      >
                        Unable to display enrollment records. Please try
                        refreshing.
                      </td>
                    </tr>
                  ) : filteredEnrollments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-12 text-center text-sm text-[#6e7d91]"
                      >
                        {search
                          ? "No enrollments match your search."
                          : "No enrollments found."}
                      </td>
                    </tr>
                  ) : (
                    filteredEnrollments.map((enrollment) => (
                      <tr
                        key={`${enrollment.OfferNo}-${enrollment.StdID}`}
                        className="transition hover:bg-[#f8fafc]"
                      >
                        <td className="whitespace-nowrap px-5 py-4 font-medium text-[#3670b0]">
                          {enrollment.StdID}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 font-medium text-[#1f2e40]">
                          {enrollment.Student?.StdName ?? "—"}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-[#526174]">
                          {enrollment.OfferNo}
                        </td>

                        <td className="px-5 py-4">
                          <p className="whitespace-nowrap font-medium text-[#1f2e40]">
                            {enrollment.Course?.CrsTitle ??
                              enrollment.Offering?.CrsNo ??
                              "—"}
                          </p>

                          <p className="mt-1 whitespace-nowrap text-xs text-[#8a97a8]">
                            {enrollment.Offering?.CrsNo ?? ""}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-[#526174]">
                          {enrollment.Offering
                            ? `${enrollment.Offering.OffSemester} ${enrollment.Offering.OffYear}`
                            : "—"}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4">
                          {enrollment.EnrGrade === null ? (
                            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-500">
                              Not graded
                            </span>
                          ) : (
                            <span className="font-semibold text-[#1f2e40]">
                              {Number(enrollment.EnrGrade).toFixed(2)}
                            </span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => openEditForm(enrollment)}
                              title="Edit enrollment"
                              aria-label={`Edit enrollment for ${enrollment.StdID} in ${enrollment.OfferNo}`}
                              className="rounded-lg p-2 text-[#3670b0] transition hover:bg-blue-50"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              onClick={() => handleDelete(enrollment)}
                              title="Delete enrollment"
                              aria-label={`Delete enrollment for ${enrollment.StdID}`}
                              className="rounded-lg p-2 text-red-500 transition hover:bg-red-50"
                            >
                              <Trash2 size={17} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Table footer */}
            <div className="flex flex-col gap-2 border-t border-[#e3e8f0] px-4 py-3 text-sm text-[#6e7d91] sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <span>
                {loading
                  ? "Loading records..."
                  : error
                    ? "Records unavailable"
                    : `Showing ${filteredEnrollments.length.toLocaleString()} of ${enrollments.length.toLocaleString()} enrollments`}
              </span>

              <span className="text-xs text-[#8a97a8] xl:hidden">
                Scroll horizontally to view all columns →
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#e3e8f0] bg-white px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[#1f2e40]">
                  {editingEnrollment
                    ? "Edit Enrollment"
                    : "Add Enrollment"}
                </h2>

                <p className="mt-1 text-sm text-[#6e7d91]">
                  {editingEnrollment
                    ? "Update the student, course offering or grade."
                    : "Register a student in a course offering."}
                </p>
              </div>

              <button
                onClick={closeForm}
                disabled={saving}
                aria-label="Close form"
                className="shrink-0 rounded-lg p-2 text-[#6e7d91] hover:bg-gray-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle size={17} className="mt-0.5 shrink-0" />
                  <span className="min-w-0 break-words">
                    {formError}
                  </span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Student <span className="text-red-500">*</span>
                </label>

                <select
                  required
                  disabled={saving}
                  value={form.StdID}
                  onChange={(event) =>
                    setForm({ ...form, StdID: event.target.value })
                  }
                  className="w-full rounded-lg border border-[#e3e8f0] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:bg-gray-100"
                >
                  <option value="">Select student</option>

                  {students.map((student) => (
                    <option key={student.StdID} value={student.StdID}>
                      {student.StdName} ({student.StdID})
                    </option>
                  ))}
                </select>

                {students.length === 0 && (
                  <p className="mt-1 text-xs text-red-500">
                    No students available. Please add a student first.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Course Offering <span className="text-red-500">*</span>
                </label>

                <select
                  required
                  disabled={saving}
                  value={form.OfferNo}
                  onChange={(event) =>
                    setForm({ ...form, OfferNo: event.target.value })
                  }
                  className="w-full rounded-lg border border-[#e3e8f0] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:bg-gray-100"
                >
                  <option value="">Select offering</option>

                  {offerings.map((offering) => {
                    const course = courses.find(
                      (item) => item.CrsNo === offering.CrsNo,
                    );

                    return (
                      <option
                        key={offering.OfferNo}
                        value={offering.OfferNo}
                      >
                        {offering.OfferNo} —{" "}
                        {course?.CrsTitle ?? offering.CrsNo} (
                        {offering.OffSemester} {offering.OffYear})
                      </option>
                    );
                  })}
                </select>

                {offerings.length === 0 && (
                  <p className="mt-1 text-xs text-red-500">
                    No offerings available. Please add an offering first.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Grade
                </label>

                <input
                  type="number"
                  min="0"
                  max="4"
                  step="0.01"
                  value={form.EnrGrade}
                  disabled={saving}
                  onChange={(event) =>
                    setForm({ ...form, EnrGrade: event.target.value })
                  }
                  placeholder="Leave blank if not graded"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:bg-gray-100"
                />

                <p className="mt-1 text-xs text-[#8a97a8]">
                  Enter a grade from 0 to 4, or leave it blank.
                </p>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-[#e3e8f0] pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-lg border border-[#e3e8f0] px-4 py-2.5 text-sm font-medium text-[#526174] hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    saving ||
                    (!editingEnrollment &&
                      (students.length === 0 || offerings.length === 0))
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3670b0] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2d6098] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving && (
                    <Loader2 size={16} className="animate-spin" />
                  )}

                  {saving
                    ? "Saving..."
                    : editingEnrollment
                      ? "Save Changes"
                      : "Add Enrollment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
