"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import AppShell from "@/components/app-shell";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activity";
import {
  Search,
  BookOpen,
  RefreshCw,
  AlertCircle,
  Plus,
  X,
  Pencil,
  Trash2,
  Loader2,
  CheckCircle2,
} from "lucide-react";

type Department = {
  DepID: string | number;
  DepName: string;
};

type Course = {
  CrsNo: string;
  CrsTitle: string;
  CrsCredit: number;
  DepID: string | number;
  Department?: Department | null;
};

type CourseForm = {
  CrsNo: string;
  CrsTitle: string;
  CrsCredit: string;
  DepID: string;
};

const emptyForm: CourseForm = {
  CrsNo: "",
  CrsTitle: "",
  CrsCredit: "3",
  DepID: "",
};

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingCourse, setEditingCourse] = useState<string | null>(null);

  const [form, setForm] = useState<CourseForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Fetch courses and departments
  async function fetchData() {
    setLoading(true);
    setError("");

    try {
      const allCourses: Course[] = [];
      const pageSize = 1000;
      let from = 0;

      // Fetch courses in batches
      while (true) {
        const { data, error: courseError } = await supabase
          .from("Course")
          .select("CrsNo, CrsTitle, CrsCredit, DepID")
          .order("CrsNo", { ascending: true })
          .range(from, from + pageSize - 1);

        if (courseError) {
          throw courseError;
        }

        const records = (data ?? []) as Course[];

        allCourses.push(...records);

        if (records.length < pageSize) {
          break;
        }

        from += pageSize;
      }

      // Fetch departments
      const { data: departmentData, error: departmentError } =
        await supabase
          .from("Department")
          .select("DepID, DepName")
          .order("DepName", { ascending: true });

      if (departmentError) {
        throw departmentError;
      }

      const departmentRows = (departmentData ?? []) as Department[];

      // Attach department information to each course
      const coursesWithDepartment = allCourses.map((course) => ({
        ...course,
        Department:
          departmentRows.find(
            (department) =>
              String(department.DepID) === String(course.DepID)
          ) ?? null,
      }));

      setCourses(coursesWithDepartment);
      setDepartments(departmentRows);
    } catch (err) {
      setCourses([]);
      setDepartments([]);

      setError(
        err instanceof Error
          ? err.message
          : (err as { message?: string })?.message ||
              "Unable to load course information."
      );
    } finally {
      setLoading(false);
    }
  }

  // Initial loading
  useEffect(() => {
    fetchData();
  }, []);

  // Search courses
  const filteredCourses = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return courses;

    return courses.filter((course) => {
      const departmentName = course.Department?.DepName ?? "";

      return (
        String(course.CrsNo).toLowerCase().includes(keyword) ||
        course.CrsTitle.toLowerCase().includes(keyword) ||
        departmentName.toLowerCase().includes(keyword) ||
        String(course.CrsCredit).includes(keyword) ||
        String(course.DepID).toLowerCase().includes(keyword)
      );
    });
  }, [courses, search]);

  // Open Add Course form
  function openAddForm() {
    setEditingCourse(null);
    setForm(emptyForm);
    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  // Open Edit Course form
  function openEditForm(course: Course) {
    setEditingCourse(course.CrsNo);

    setForm({
      CrsNo: course.CrsNo,
      CrsTitle: course.CrsTitle,
      CrsCredit: String(course.CrsCredit),
      DepID: String(course.DepID),
    });

    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  // Close form
  function closeForm() {
    if (saving) return;

    setShowForm(false);
    setEditingCourse(null);
    setForm(emptyForm);
    setFormError("");
  }

  // Update form fields
  function updateForm(field: keyof CourseForm, value: string) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // Create or Update Course
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setFormError("");
    setSuccessMessage("");

    const courseNo = form.CrsNo.trim();
    const courseTitle = form.CrsTitle.trim();
    const credits = Number(form.CrsCredit);

    // Validate required fields
    if (!courseNo || !courseTitle || !form.DepID) {
      setFormError("Please complete all required fields.");
      return;
    }

    // Validate credits
    if (
      form.CrsCredit.trim() === "" ||
      !Number.isFinite(credits) ||
      !Number.isInteger(credits) ||
      credits <= 0
    ) {
      setFormError(
        "Credits must be a positive whole number greater than 0."
      );
      return;
    }

    // Find selected department
    const selectedDepartment = departments.find(
      (department) =>
        String(department.DepID) === form.DepID
    );

    if (!selectedDepartment) {
      setFormError(
        "The selected Department is invalid. Please refresh the department list."
      );
      return;
    }

    const wasEditing = editingCourse !== null;
    const oldCourseId = editingCourse;
    const courseId = courseNo;

    const courseData = {
      CrsNo: courseNo,
      CrsTitle: courseTitle,
      CrsCredit: credits,
      DepID: selectedDepartment.DepID,
    };

    setSaving(true);

    try {
      let submitError = null;

      if (wasEditing) {
        // Update existing course
        const { error } = await supabase
          .from("Course")
          .update(courseData)
          .eq("CrsNo", oldCourseId!);

        submitError = error;
      } else {
        // Create new course
        const { error } = await supabase
          .from("Course")
          .insert([courseData]);

        submitError = error;
      }

      if (submitError) {
        setFormError(submitError.message);
        return;
      }

      // Save activity history
      await logActivity({
        action: wasEditing ? "Updated" : "Added",
        entityType: "Course",
        recordId: courseId,
        description: wasEditing
          ? oldCourseId !== courseId
            ? `Updated course ${courseTitle} (ID: ${oldCourseId} → ${courseId})`
            : `Updated course ${courseTitle} (${courseId})`
          : `Added course ${courseTitle} (${courseId})`,
      });

      setShowForm(false);
      setEditingCourse(null);
      setForm(emptyForm);

      setSuccessMessage(
        wasEditing
          ? "Course updated successfully."
          : "Course added successfully."
      );

      await fetchData();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Unable to save course information."
      );
    } finally {
      setSaving(false);
    }
  }

  // Delete Course
  async function handleDelete(courseNo: string) {
    const confirmed = window.confirm(
      `Are you sure you want to delete course "${courseNo}"?`
    );

    if (!confirmed) return;

    setError("");
    setSuccessMessage("");

    const { error: deleteError } = await supabase
      .from("Course")
      .delete()
      .eq("CrsNo", courseNo);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    // Save activity history
    await logActivity({
      action: "Deleted",
      entityType: "Course",
      recordId: courseNo,
      description: `Deleted course ${courseNo}`,
    });

    setSuccessMessage("Course deleted successfully.");

    await fetchData();
  }

  return (
    <AppShell title="Courses">
      <div className="min-h-screen min-w-0 bg-[#f6f8fb] p-4 sm:p-6 lg:p-8">
        <div className="mx-auto w-full min-w-0 max-w-[1400px] space-y-6">

          {/* Page Header */}
          <section className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold text-[#1f2e40] sm:text-2xl">
                Course Management
              </h2>

              <p className="mt-1 text-sm text-[#6e7d91]">
                Manage courses and their department assignments.
              </p>
            </div>

            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#3670b0] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2d6098]"
            >
              <Plus size={17} />
              Add Course
            </button>
          </section>

          {/* Success Message */}
          {successMessage && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700"
            >
              <div className="flex min-w-0 items-center gap-2">
                <CheckCircle2
                  size={18}
                  className="shrink-0"
                />

                <span>{successMessage}</span>
              </div>

              <button
                type="button"
                onClick={() => setSuccessMessage("")}
                className="shrink-0 rounded-md p-1 hover:bg-green-100"
                aria-label="Dismiss message"
              >
                <X size={17} />
              </button>
            </div>
          )}

          {/* Statistics */}
          <section className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">

            {/* Total Courses */}
            <div className="min-w-0 rounded-xl border border-[#e3e8f0] bg-white p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-[#6e7d91]">
                    Total Courses
                  </p>

                  {loading ? (
                    <div className="mt-3 h-8 w-16 animate-pulse rounded-md bg-[#e3e8f0]" />
                  ) : (
                    <p className="mt-2 text-3xl font-semibold text-[#1f2e40]">
                      {error
                        ? "—"
                        : courses.length.toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="shrink-0 rounded-lg bg-[#edf4fc] p-3 text-[#3670b0]">
                  <BookOpen size={23} />
                </div>
              </div>
            </div>

            {/* Matching Courses */}
            <div className="min-w-0 rounded-xl border border-[#e3e8f0] bg-white p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-[#6e7d91]">
                    Matching Courses
                  </p>

                  {loading ? (
                    <div className="mt-3 h-8 w-16 animate-pulse rounded-md bg-[#e3e8f0]" />
                  ) : (
                    <p className="mt-2 text-3xl font-semibold text-[#1f2e40]">
                      {error
                        ? "—"
                        : filteredCourses.length.toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="shrink-0 rounded-lg bg-[#edf4fc] p-3 text-[#3670b0]">
                  <Search size={23} />
                </div>
              </div>
            </div>
          </section>

          {/* Course Table */}
          <section className="w-full min-w-0 overflow-hidden rounded-xl border border-[#e3e8f0] bg-white">

            {/* Table Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e8f0] p-4 sm:p-5">
              <div className="min-w-0">
                <h3 className="font-semibold text-[#1f2e40]">
                  Course Records
                </h3>

                <p className="mt-1 text-sm text-[#6e7d91]">
                  Browse and manage course information.
                </p>
              </div>

              <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">

                {/* Search */}
                <div className="relative min-w-0 flex-1 sm:w-72">
                  <Search
                    size={17}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8a98a9]"
                  />

                  <input
                    type="search"
                    value={search}
                    onChange={(event) =>
                      setSearch(event.target.value)
                    }
                    placeholder="Search courses..."
                    aria-label="Search courses"
                    className="h-10 w-full min-w-0 rounded-lg border border-[#dce3ec] pl-10 pr-3 text-sm text-[#1f2e40] outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10"
                  />
                </div>

                {/* Refresh */}
                <button
                  type="button"
                  onClick={fetchData}
                  disabled={loading}
                  title="Refresh records"
                  aria-label="Refresh course records"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#dce3ec] bg-white text-[#526276] transition-colors hover:border-[#3670b0] hover:bg-[#edf4fc] hover:text-[#3670b0] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    size={17}
                    className={
                      loading ? "animate-spin" : ""
                    }
                  />
                </button>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div
                role="alert"
                className="m-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:m-5"
              >
                <AlertCircle
                  size={18}
                  className="mt-0.5 shrink-0"
                />

                <div className="min-w-0 break-words">
                  <p className="font-semibold">
                    Unable to load course records
                  </p>

                  <p className="mt-1">{error}</p>
                </div>
              </div>
            )}

            {/* Scrollable Table */}
            <div
              className="w-full min-w-0 max-w-full overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label="Course records table"
            >
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="bg-[#f8fafc] text-xs uppercase tracking-wide text-[#6e7d91]">
                  <tr>
                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Course ID
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Course Name
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Credits
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Department
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 text-center font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#edf0f4]">

                  {/* Loading State */}
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-16">
                        <div
                          role="status"
                          className="flex flex-col items-center justify-center gap-3 text-[#6e7d91]"
                        >
                          <Loader2
                            size={28}
                            className="animate-spin text-[#3670b0]"
                          />

                          <p className="text-sm font-medium">
                            Loading course records...
                          </p>

                          <p className="text-xs">
                            Please wait a moment.
                          </p>
                        </div>
                      </td>
                    </tr>

                  ) : error ? (

                    /* Error State */
                    <tr>
                      <td colSpan={5} className="px-5 py-14">
                        <div className="flex flex-col items-center justify-center gap-3 text-[#6e7d91]">
                          <AlertCircle
                            size={28}
                            className="text-red-400"
                          />

                          <p className="text-sm">
                            Unable to display course records.
                          </p>

                          <button
                            type="button"
                            onClick={fetchData}
                            className="text-sm font-medium text-[#3670b0] hover:underline"
                          >
                            Try again
                          </button>
                        </div>
                      </td>
                    </tr>

                  ) : filteredCourses.length === 0 ? (

                    /* Empty State */
                    <tr>
                      <td colSpan={5} className="px-5 py-16">
                        <div className="flex flex-col items-center justify-center gap-3">
                          <div className="rounded-full bg-[#f1f5f9] p-4 text-[#8a98a9]">
                            {courses.length === 0 ? (
                              <BookOpen size={28} />
                            ) : (
                              <Search size={28} />
                            )}
                          </div>

                          <p className="font-medium text-[#34465c]">
                            {courses.length === 0
                              ? "No course records found."
                              : "No matching courses."}
                          </p>

                          <p className="text-sm text-[#6e7d91]">
                            {courses.length === 0
                              ? "Add a course to get started."
                              : "Try searching with a different keyword."}
                          </p>

                          {search.trim() && (
                            <button
                              type="button"
                              onClick={() => setSearch("")}
                              className="text-sm font-medium text-[#3670b0] hover:underline"
                            >
                              Clear search
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>

                  ) : (

                    /* Course Records */
                    filteredCourses.map((course) => (
                      <tr
                        key={course.CrsNo}
                        className="transition-colors hover:bg-[#f8fafc]"
                      >
                        <td className="whitespace-nowrap px-5 py-4 font-medium text-[#3670b0]">
                          {course.CrsNo}
                        </td>

                        <td className="px-5 py-4 font-medium text-[#1f2e40]">
                          {course.CrsTitle}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-[#526276]">
                          {course.CrsCredit}
                        </td>

                        <td className="px-5 py-4 text-[#526276]">
                          {course.Department?.DepName ??
                            course.DepID}
                        </td>

                        {/* Actions */}
                        <td className="whitespace-nowrap px-5 py-4">
                          <div className="flex items-center justify-center gap-2">

                            {/* Edit */}
                            <button
                              type="button"
                              onClick={() =>
                                openEditForm(course)
                              }
                              title="Edit course"
                              aria-label="Edit course"
                              className="rounded-lg p-2 text-[#3670b0] transition-colors hover:bg-[#edf4fc]"
                            >
                              <Pencil size={17} />
                            </button>

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={() =>
                                handleDelete(course.CrsNo)
                              }
                              title="Delete course"
                              aria-label="Delete course"
                              className="rounded-lg p-2 text-red-500 transition-colors hover:bg-red-50"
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

            {/* Table Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e3e8f0] px-5 py-4 text-sm text-[#6e7d91]">
              <span>
                {loading
                  ? "Loading records..."
                  : error
                    ? "Records unavailable"
                    : `Showing ${filteredCourses.length.toLocaleString()} of ${courses.length.toLocaleString()} course records`}
              </span>

              <span className="text-xs text-[#8a98a9] xl:hidden">
                Scroll horizontally to view all columns.
              </span>
            </div>
          </section>
        </div>

        {/* Add / Edit Course Modal */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#132f4d]/40 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="course-modal-title"
              className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-xl"
            >

              {/* Modal Header */}
              <div className="flex items-start justify-between gap-4 border-b border-[#e3e8f0] px-4 py-5 sm:px-6">
                <div className="min-w-0">
                  <h3
                    id="course-modal-title"
                    className="text-lg font-semibold text-[#1f2e40]"
                  >
                    {editingCourse
                      ? "Edit Course"
                      : "Add New Course"}
                  </h3>

                  <p className="mt-1 text-sm text-[#6e7d91]">
                    Enter the course information below.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="shrink-0 rounded-lg p-2 text-[#6e7d91] transition-colors hover:bg-[#f1f4f8] disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label="Close form"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Form */}
              <form
                onSubmit={handleSubmit}
                className="space-y-5 p-4 sm:p-6"
              >

                {/* Form Error */}
                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    <AlertCircle
                      size={17}
                      className="mt-0.5 shrink-0"
                    />

                    <span className="min-w-0 break-words">
                      {formError}
                    </span>
                  </div>
                )}

                {/* Course ID */}
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-sm font-medium text-[#34465c]">
                    Course ID *
                  </span>

                  <input
                    required
                    value={form.CrsNo}
                    disabled={saving}
                    onChange={(event) =>
                      updateForm("CrsNo", event.target.value)
                    }
                    placeholder="e.g. IT101"
                    className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                  />
                </label>

                {/* Course Name */}
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-sm font-medium text-[#34465c]">
                    Course Name *
                  </span>

                  <input
                    required
                    disabled={saving}
                    value={form.CrsTitle}
                    onChange={(event) =>
                      updateForm("CrsTitle", event.target.value)
                    }
                    placeholder="Enter course name"
                    className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                  />
                </label>

                {/* Credits */}
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-sm font-medium text-[#34465c]">
                    Credits *
                  </span>

                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    disabled={saving}
                    value={form.CrsCredit}
                    onChange={(event) =>
                      updateForm("CrsCredit", event.target.value)
                    }
                    placeholder="Enter number of credits"
                    className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                  />

                  <p className="text-xs text-[#8a98a9]">
                    Enter a positive whole number of credits.
                  </p>
                </label>

                {/* Department */}
                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="course-department"
                    className="text-sm font-medium text-[#34465c]"
                  >
                    Department *
                  </label>

                  <select
                    id="course-department"
                    required
                    value={form.DepID}
                    onChange={(event) =>
                      updateForm("DepID", event.target.value)
                    }
                    disabled={
                      saving || departments.length === 0
                    }
                    className="w-full min-w-0 rounded-lg border border-[#dce3ec] bg-white px-3 py-2.5 text-sm outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f8fafc]"
                  >
                    <option value="">
                      {departments.length === 0
                        ? "No departments available"
                        : "Select department"}
                    </option>

                    {departments.map((department) => (
                      <option
                        key={String(department.DepID)}
                        value={String(department.DepID)}
                      >
                        {department.DepName} ({department.DepID})
                      </option>
                    ))}
                  </select>

                  {departments.length === 0 && (
                    <div className="flex items-start gap-2 text-xs text-red-600">
                      <AlertCircle
                        size={14}
                        className="mt-0.5 shrink-0"
                      />

                      <span>
                        No departments available. Please check the Department table and refresh the page.
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={fetchData}
                    disabled={loading || saving}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#3670b0] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw
                      size={12}
                      className={
                        loading ? "animate-spin" : ""
                      }
                    />

                    Refresh department list
                  </button>
                </div>

                {/* Form Actions */}
                <div className="flex flex-wrap justify-end gap-3 border-t border-[#edf0f4] pt-5">

                  {/* Cancel */}
                  <button
                    type="button"
                    onClick={closeForm}
                    disabled={saving}
                    className="rounded-lg border border-[#dce3ec] px-5 py-2.5 text-sm font-medium text-[#526276] transition-colors hover:bg-[#f8fafc] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  {/* Save */}
                  <button
                    type="submit"
                    disabled={
                      saving || departments.length === 0
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3670b0] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2d6098] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2
                        size={16}
                        className="animate-spin"
                      />
                    ) : editingCourse ? (
                      <Pencil size={16} />
                    ) : (
                      <Plus size={16} />
                    )}

                    {saving
                      ? "Saving..."
                      : editingCourse
                        ? "Save Changes"
                        : "Create Course"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}