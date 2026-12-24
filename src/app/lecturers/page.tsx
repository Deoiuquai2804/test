"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import AppShell from "@/components/app-shell";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activity";
import {
  Search,
  Users,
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

type Lecturer = {
  LecID: string;
  LecName: string;
  DepID: string | number;
  LecSalary: number;
  LecSupervisor: string | null;
  Department?: Department | null;
  Supervisor?: {
    LecID: string;
    LecName: string;
  } | null;
};

type LecturerForm = {
  LecID: string;
  LecName: string;
  DepID: string;
  LecSalary: string;
  LecSupervisor: string;
};

const emptyForm: LecturerForm = {
  LecID: "",
  LecName: "",
  DepID: "",
  LecSalary: "0",
  LecSupervisor: "",
};

export default function LecturersPage() {
  const [lecturers, setLecturers] = useState<Lecturer[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingLecturer, setEditingLecturer] = useState<string | null>(null);

  const [form, setForm] = useState<LecturerForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Fetch lecturers and departments
  async function fetchData() {
    setLoading(true);
    setError("");

    try {
      const [lecturerResult, departmentResult] = await Promise.all([
        supabase
          .from("Lecturer")
          .select("LecID, LecName, DepID, LecSalary, LecSupervisor")
          .order("LecID", { ascending: true }),

        supabase
          .from("Department")
          .select("DepID, DepName")
          .order("DepName", { ascending: true }),
      ]);

      if (lecturerResult.error) {
        throw lecturerResult.error;
      }

      if (departmentResult.error) {
        throw departmentResult.error;
      }

      const lecturerRows = (lecturerResult.data ?? []) as Lecturer[];
      const departmentRows = (departmentResult.data ?? []) as Department[];

      const lecturersWithRelations = lecturerRows.map((lecturer) => ({
        ...lecturer,

        Department:
          departmentRows.find(
            (department) =>
              String(department.DepID) === String(lecturer.DepID)
          ) ?? null,

        Supervisor:
          lecturerRows.find(
            (item) => item.LecID === lecturer.LecSupervisor
          ) ?? null,
      }));

      setLecturers(lecturersWithRelations);
      setDepartments(departmentRows);
    } catch (err) {
      setLecturers([]);
      setDepartments([]);

      setError(
        err instanceof Error
          ? err.message
          : (err as { message?: string })?.message ||
              "Unable to load lecturer information."
      );
    } finally {
      setLoading(false);
    }
  }

  // Initial loading
  useEffect(() => {
    fetchData();
  }, []);

  // Search lecturers
  const filteredLecturers = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return lecturers;

    return lecturers.filter((lecturer) => {
      const departmentName = lecturer.Department?.DepName ?? "";
      const supervisorName = lecturer.Supervisor?.LecName ?? "";

      return (
        lecturer.LecID.toLowerCase().includes(keyword) ||
        lecturer.LecName.toLowerCase().includes(keyword) ||
        departmentName.toLowerCase().includes(keyword) ||
        supervisorName.toLowerCase().includes(keyword) ||
        String(lecturer.DepID).toLowerCase().includes(keyword) ||
        String(lecturer.LecSalary).includes(keyword)
      );
    });
  }, [lecturers, search]);

  // Open Add Lecturer form
  function openAddForm() {
    setEditingLecturer(null);
    setForm(emptyForm);
    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  // Open Edit Lecturer form
  function openEditForm(lecturer: Lecturer) {
    setEditingLecturer(lecturer.LecID);

    setForm({
      LecID: lecturer.LecID,
      LecName: lecturer.LecName,
      DepID: String(lecturer.DepID),
      LecSalary: String(lecturer.LecSalary),
      LecSupervisor: lecturer.LecSupervisor ?? "",
    });

    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  // Close form
  function closeForm() {
    if (saving) return;

    setShowForm(false);
    setEditingLecturer(null);
    setForm(emptyForm);
    setFormError("");
  }

  // Update form fields
  function updateForm(field: keyof LecturerForm, value: string) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // Create or Update Lecturer
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setFormError("");
    setSuccessMessage("");

    const lecturerId = form.LecID.trim();
    const lecturerName = form.LecName.trim();
    const salary = Number(form.LecSalary);

    // Validate required fields
    if (!lecturerId || !lecturerName || !form.DepID) {
      setFormError("Please complete all required fields.");
      return;
    }

    // Validate salary
    if (
      form.LecSalary.trim() === "" ||
      !Number.isFinite(salary) ||
      salary < 0
    ) {
      setFormError("Salary must be a valid number equal to or greater than 0.");
      return;
    }

    // Validate department
    const selectedDepartment = departments.find(
      (department) =>
        String(department.DepID) === form.DepID
    );

    if (!selectedDepartment) {
      setFormError(
        "The selected department is invalid. Please refresh the department list."
      );
      return;
    }

    // Validate supervisor
    if (
      form.LecSupervisor &&
      form.LecSupervisor === lecturerId
    ) {
      setFormError("A lecturer cannot be their own supervisor.");
      return;
    }

    if (
      form.LecSupervisor &&
      !lecturers.some(
        (lecturer) => lecturer.LecID === form.LecSupervisor
      )
    ) {
      setFormError(
        "The selected supervisor does not exist. Please refresh the lecturer list."
      );
      return;
    }

    const wasEditing = editingLecturer !== null;
    const lecturerRecordId = wasEditing
      ? editingLecturer!
      : lecturerId;

    const lecturerData = {
      LecName: lecturerName,
      DepID: selectedDepartment.DepID,
      LecSalary: salary,
      LecSupervisor: form.LecSupervisor || null,
    };

    setSaving(true);

    try {
      let submitError = null;

      if (wasEditing) {
        // Update existing lecturer
        const { error } = await supabase
          .from("Lecturer")
          .update(lecturerData)
          .eq("LecID", editingLecturer!);

        submitError = error;
      } else {
        // Create new lecturer
        const { error } = await supabase
          .from("Lecturer")
          .insert([
            {
              LecID: lecturerId,
              ...lecturerData,
            },
          ]);

        submitError = error;
      }

      if (submitError) {
        setFormError(submitError.message);
        return;
      }

      // Save activity history
      await logActivity({
        action: wasEditing ? "Updated" : "Added",
        entityType: "Lecturer",
        recordId: lecturerRecordId,
        description: wasEditing
          ? `Updated lecturer ${lecturerName} (${lecturerRecordId})`
          : `Added lecturer ${lecturerName} (${lecturerRecordId})`,
      });

      setShowForm(false);
      setEditingLecturer(null);
      setForm(emptyForm);

      setSuccessMessage(
        wasEditing
          ? "Lecturer updated successfully."
          : "Lecturer added successfully."
      );

      await fetchData();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Unable to save lecturer information."
      );
    } finally {
      setSaving(false);
    }
  }

  // Delete Lecturer
  async function handleDelete(lecturerId: string) {
    const confirmed = window.confirm(
      `Are you sure you want to delete lecturer "${lecturerId}"?`
    );

    if (!confirmed) return;

    setError("");
    setSuccessMessage("");

    const { error: deleteError } = await supabase
      .from("Lecturer")
      .delete()
      .eq("LecID", lecturerId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    // Save activity history
    await logActivity({
      action: "Deleted",
      entityType: "Lecturer",
      recordId: lecturerId,
      description: `Deleted lecturer ${lecturerId}`,
    });

    setSuccessMessage("Lecturer deleted successfully.");

    await fetchData();
  }

  return (
    <AppShell title="Lecturers">
      <div className="min-h-screen min-w-0 bg-[#f6f8fb] p-4 sm:p-6 lg:p-8">
        <div className="mx-auto w-full min-w-0 max-w-[1400px] space-y-6">

          {/* Page Header */}
          <section className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold text-[#1f2e40] sm:text-2xl">
                Lecturer Management
              </h2>

              <p className="mt-1 text-sm text-[#6e7d91]">
                Manage lecturers and their department assignments.
              </p>
            </div>

            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#3670b0] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2d6098]"
            >
              <Plus size={17} />
              Add Lecturer
            </button>
          </section>

          {/* Success Message */}
          {successMessage && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700"
            >
              <div className="flex min-w-0 items-center gap-2">
                <CheckCircle2 size={18} className="shrink-0" />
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

            {/* Total Lecturers */}
            <div className="min-w-0 rounded-xl border border-[#e3e8f0] bg-white p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-[#6e7d91]">
                    Total Lecturers
                  </p>

                  {loading ? (
                    <div className="mt-3 h-8 w-16 animate-pulse rounded-md bg-[#e3e8f0]" />
                  ) : (
                    <p className="mt-2 text-3xl font-semibold text-[#1f2e40]">
                      {error
                        ? "—"
                        : lecturers.length.toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="shrink-0 rounded-lg bg-[#edf4fc] p-3 text-[#3670b0]">
                  <Users size={23} />
                </div>
              </div>
            </div>

            {/* Matching Lecturers */}
            <div className="min-w-0 rounded-xl border border-[#e3e8f0] bg-white p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-[#6e7d91]">
                    Matching Lecturers
                  </p>

                  {loading ? (
                    <div className="mt-3 h-8 w-16 animate-pulse rounded-md bg-[#e3e8f0]" />
                  ) : (
                    <p className="mt-2 text-3xl font-semibold text-[#1f2e40]">
                      {error
                        ? "—"
                        : filteredLecturers.length.toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="shrink-0 rounded-lg bg-[#edf4fc] p-3 text-[#3670b0]">
                  <Search size={23} />
                </div>
              </div>
            </div>
          </section>

          {/* Lecturer Table */}
          <section className="w-full min-w-0 overflow-hidden rounded-xl border border-[#e3e8f0] bg-white">

            {/* Table Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e8f0] p-4 sm:p-5">
              <div className="min-w-0">
                <h3 className="font-semibold text-[#1f2e40]">
                  Lecturer Records
                </h3>

                <p className="mt-1 text-sm text-[#6e7d91]">
                  Browse and manage lecturer information.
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
                    placeholder="Search lecturers..."
                    aria-label="Search lecturers"
                    className="h-10 w-full min-w-0 rounded-lg border border-[#dce3ec] pl-10 pr-3 text-sm text-[#1f2e40] outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10"
                  />
                </div>

                {/* Refresh */}
                <button
                  type="button"
                  onClick={fetchData}
                  disabled={loading}
                  title="Refresh records"
                  aria-label="Refresh lecturer records"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#dce3ec] bg-white text-[#526276] transition-colors hover:border-[#3670b0] hover:bg-[#edf4fc] hover:text-[#3670b0] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    size={17}
                    className={loading ? "animate-spin" : ""}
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
                    Unable to load lecturer records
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
              aria-label="Lecturer records table"
            >
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-[#f8fafc] text-xs uppercase tracking-wide text-[#6e7d91]">
                  <tr>
                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Lecturer ID
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Full Name
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Department
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Salary
                    </th>

                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Supervisor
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
                      <td colSpan={6} className="px-5 py-16">
                        <div
                          role="status"
                          className="flex flex-col items-center justify-center gap-3 text-[#6e7d91]"
                        >
                          <Loader2
                            size={28}
                            className="animate-spin text-[#3670b0]"
                          />

                          <p className="text-sm font-medium">
                            Loading lecturer records...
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
                      <td colSpan={6} className="px-5 py-14">
                        <div className="flex flex-col items-center justify-center gap-3 text-[#6e7d91]">
                          <AlertCircle
                            size={28}
                            className="text-red-400"
                          />

                          <p className="text-sm">
                            Unable to display lecturer records.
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
                  ) : filteredLecturers.length === 0 ? (

                    /* Empty State */
                    <tr>
                      <td colSpan={6} className="px-5 py-16">
                        <div className="flex flex-col items-center justify-center gap-3">
                          <div className="rounded-full bg-[#f1f5f9] p-4 text-[#8a98a9]">
                            {lecturers.length === 0 ? (
                              <Users size={28} />
                            ) : (
                              <Search size={28} />
                            )}
                          </div>

                          <p className="font-medium text-[#34465c]">
                            {lecturers.length === 0
                              ? "No lecturer records found."
                              : "No matching lecturers."}
                          </p>

                          <p className="text-sm text-[#6e7d91]">
                            {lecturers.length === 0
                              ? "Add a lecturer to get started."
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

                    /* Lecturer Records */
                    filteredLecturers.map((lecturer) => (
                      <tr
                        key={lecturer.LecID}
                        className="transition-colors hover:bg-[#f8fafc]"
                      >
                        <td className="whitespace-nowrap px-5 py-4 font-medium text-[#3670b0]">
                          {lecturer.LecID}
                        </td>

                        <td className="px-5 py-4 font-medium text-[#1f2e40]">
                          {lecturer.LecName}
                        </td>

                        <td className="px-5 py-4 text-[#526276]">
                          {lecturer.Department?.DepName ??
                            lecturer.DepID}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-[#526276]">
                          {Number(lecturer.LecSalary).toLocaleString(
                            "en-US"
                          )}
                        </td>

                        <td className="px-5 py-4 text-[#526276]">
                          {lecturer.Supervisor
                            ? lecturer.Supervisor.LecName
                            : "—"}
                        </td>

                        {/* Actions */}
                        <td className="whitespace-nowrap px-5 py-4">
                          <div className="flex items-center justify-center gap-2">

                            {/* Edit */}
                            <button
                              type="button"
                              onClick={() =>
                                openEditForm(lecturer)
                              }
                              title="Edit lecturer"
                              aria-label="Edit lecturer"
                              className="rounded-lg p-2 text-[#3670b0] transition-colors hover:bg-[#edf4fc]"
                            >
                              <Pencil size={17} />
                            </button>

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={() =>
                                handleDelete(lecturer.LecID)
                              }
                              title="Delete lecturer"
                              aria-label="Delete lecturer"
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
                    : `Showing ${filteredLecturers.length.toLocaleString()} of ${lecturers.length.toLocaleString()} lecturer records`}
              </span>

              <span className="text-xs text-[#8a98a9] xl:hidden">
                Scroll horizontally to view all columns.
              </span>
            </div>
          </section>
        </div>

        {/* Add / Edit Lecturer Modal */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#132f4d]/40 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="lecturer-modal-title"
              className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-xl"
            >

              {/* Modal Header */}
              <div className="flex items-start justify-between gap-4 border-b border-[#e3e8f0] px-4 py-5 sm:px-6">
                <div className="min-w-0">
                  <h3
                    id="lecturer-modal-title"
                    className="text-lg font-semibold text-[#1f2e40]"
                  >
                    {editingLecturer
                      ? "Edit Lecturer"
                      : "Add New Lecturer"}
                  </h3>

                  <p className="mt-1 text-sm text-[#6e7d91]">
                    Enter the lecturer information below.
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

                {/* Lecturer ID */}
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-sm font-medium text-[#34465c]">
                    Lecturer ID *
                  </span>

                  <input
                    required
                    value={form.LecID}
                    disabled={Boolean(editingLecturer) || saving}
                    onChange={(event) =>
                      updateForm("LecID", event.target.value)
                    }
                    placeholder="Enter lecturer ID"
                    className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                  />
                </label>

                {/* Lecturer Name */}
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-sm font-medium text-[#34465c]">
                    Full Name *
                  </span>

                  <input
                    required
                    disabled={saving}
                    value={form.LecName}
                    onChange={(event) =>
                      updateForm("LecName", event.target.value)
                    }
                    placeholder="Enter lecturer name"
                    className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                  />
                </label>

                {/* Department */}
                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="lecturer-department"
                    className="text-sm font-medium text-[#34465c]"
                  >
                    Department *
                  </label>

                  <select
                    id="lecturer-department"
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
                </div>

                {/* Salary */}
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-sm font-medium text-[#34465c]">
                    Salary *
                  </span>

                  <input
                    required
                    type="number"
                    min="0"
                    step="any"
                    disabled={saving}
                    value={form.LecSalary}
                    onChange={(event) =>
                      updateForm("LecSalary", event.target.value)
                    }
                    placeholder="Enter salary"
                    className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                  />

                  <p className="text-xs text-[#8a98a9]">
                    Salary must be a valid number equal to or greater than 0.
                  </p>
                </label>

                {/* Supervisor */}
                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="lecturer-supervisor"
                    className="text-sm font-medium text-[#34465c]"
                  >
                    Supervisor
                  </label>

                  <select
                    id="lecturer-supervisor"
                    value={form.LecSupervisor}
                    onChange={(event) =>
                      updateForm("LecSupervisor", event.target.value)
                    }
                    disabled={saving}
                    className="w-full min-w-0 rounded-lg border border-[#dce3ec] bg-white px-3 py-2.5 text-sm outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f8fafc]"
                  >
                    <option value="">No supervisor</option>

                    {lecturers
                      .filter(
                        (lecturer) =>
                          lecturer.LecID !== form.LecID
                      )
                      .map((lecturer) => (
                        <option
                          key={lecturer.LecID}
                          value={lecturer.LecID}
                        >
                          {lecturer.LecName} ({lecturer.LecID})
                        </option>
                      ))}
                  </select>

                  <p className="text-xs text-[#8a98a9]">
                    Select an existing lecturer or leave this field empty.
                  </p>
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
                    ) : editingLecturer ? (
                      <Pencil size={16} />
                    ) : (
                      <Plus size={16} />
                    )}

                    {saving
                      ? "Saving..."
                      : editingLecturer
                        ? "Save Changes"
                        : "Create Lecturer"}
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