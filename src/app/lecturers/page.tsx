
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

  const fetchData = async () => {
    setLoading(true);
    setError("");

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
      setError(lecturerResult.error.message);
      setLecturers([]);
    } else {
      const lecturerRows = (lecturerResult.data ?? []) as Lecturer[];
      const departmentRows = (departmentResult.data ?? []) as Department[];

      const lecturersWithRelations = lecturerRows.map((lecturer) => ({
        ...lecturer,
        Department:
          departmentRows.find(
            (department) =>
              String(department.DepID) === String(lecturer.DepID),
          ) ?? null,
        Supervisor: lecturerRows.find(
          (item) => item.LecID === lecturer.LecSupervisor,
        ) ?? null,
      }));

      setLecturers(lecturersWithRelations);
    }

    if (departmentResult.error) {
      setError((current) =>
        current
          ? `${current} | ${departmentResult.error!.message}`
          : departmentResult.error!.message,
      );
      setDepartments([]);
    } else {
      setDepartments((departmentResult.data ?? []) as Department[]);
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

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
        supervisorName.toLowerCase().includes(keyword)
      );
    });
  }, [lecturers, search]);

  const openAddForm = () => {
    setEditingLecturer(null);
    setForm(emptyForm);
    setFormError("");
    setShowForm(true);
  };

  const openEditForm = (lecturer: Lecturer) => {
    setEditingLecturer(lecturer.LecID);
    setForm({
      LecID: lecturer.LecID,
      LecName: lecturer.LecName,
      DepID: String(lecturer.DepID),
      LecSalary: String(lecturer.LecSalary),
      LecSupervisor: lecturer.LecSupervisor ?? "",
    });
    setFormError("");
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    setEditingLecturer(null);
    setForm(emptyForm);
    setFormError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    setSuccessMessage("");

    const lecturerId = form.LecID.trim();
    const lecturerName = form.LecName.trim();
    const salary = Number(form.LecSalary);

    if (!lecturerId || !lecturerName || !form.DepID) {
      setFormError("Please complete all required fields.");
      return;
    }

    if (!Number.isFinite(salary) || salary < 0) {
      setFormError("Salary must be zero or greater.");
      return;
    }

    if (form.LecSupervisor && form.LecSupervisor === lecturerId) {
      setFormError("A lecturer cannot be their own supervisor.");
      return;
    }

    const wasEditing = editingLecturer !== null;
    const lecturerRecordId = wasEditing ? editingLecturer! : lecturerId;

    const lecturerData = {
      LecName: lecturerName,
      DepID: form.DepID,
      LecSalary: salary,
      LecSupervisor: form.LecSupervisor || null,
    };

    setSaving(true);

    const result = wasEditing
      ? await supabase
          .from("Lecturer")
          .update(lecturerData)
          .eq("LecID", editingLecturer!)
      : await supabase.from("Lecturer").insert([
          {
            LecID: lecturerId,
            ...lecturerData,
          },
        ]);

    setSaving(false);

    if (result.error) {
      setFormError(result.error.message);
      return;
    }

    await logActivity({
      action: wasEditing ? "Updated" : "Added",
      entityType: "Lecturer",
      recordId: lecturerRecordId,
      description: wasEditing
        ? `Updated lecturer ${lecturerName} (${lecturerRecordId})`
        : `Added lecturer ${lecturerName} (${lecturerRecordId})`,
    });

    setSuccessMessage(
      wasEditing
        ? "Lecturer updated successfully."
        : "Lecturer added successfully.",
    );

    setShowForm(false);
    setEditingLecturer(null);
    setForm(emptyForm);
    await fetchData();
  };

  const handleDelete = async (lecturerId: string) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete lecturer "${lecturerId}"?`,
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

    await logActivity({
      action: "Deleted",
      entityType: "Lecturer",
      recordId: lecturerId,
      description: `Deleted lecturer ${lecturerId}`,
    });

    setSuccessMessage("Lecturer deleted successfully.");
    await fetchData();
  };

  return (
    <AppShell title="Lecturers">
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-[#1f2e40]">
              Lecturer Management
            </h1>
            <p className="mt-1 text-sm text-[#6e7d91]">
              Manage lecturers and their department assignments.
            </p>
          </div>

          <button
            onClick={openAddForm}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3670b0] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2d6098]"
          >
            <Plus size={18} />
            Add New Lecturer
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#6e7d91]">Total Lecturers</p>
                <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                  {lecturers.length}
                </p>
              </div>
              <div className="rounded-lg bg-blue-50 p-3 text-[#3670b0]">
                <Users size={22} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#6e7d91]">Matching Lecturers</p>
                <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                  {filteredLecturers.length}
                </p>
              </div>
              <div className="rounded-lg bg-blue-50 p-3 text-[#3670b0]">
                <Search size={22} />
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {successMessage}
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-[#e3e8f0] bg-white">
          <div className="flex flex-col gap-3 border-b border-[#e3e8f0] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-[#1f2e40]">
                Lecturer List
              </h2>
              <p className="mt-1 text-sm text-[#6e7d91]">
                View and manage all lecturers in the system.
              </p>
            </div>

            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1 sm:w-72">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8a97a8]"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search lecturers..."
                  className="w-full rounded-lg border border-[#e3e8f0] py-2.5 pl-9 pr-3 text-sm text-[#1f2e40] outline-none transition focus:border-[#3670b0]"
                />
              </div>

              <button
                onClick={fetchData}
                disabled={loading}
                title="Refresh"
                className="rounded-lg border border-[#e3e8f0] px-3 text-[#6e7d91] transition hover:bg-gray-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={17}
                  className={loading ? "animate-spin" : ""}
                />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-[#f8fafc] text-xs uppercase text-[#6e7d91]">
                <tr>
                  <th className="px-5 py-4 font-semibold">Lecturer ID</th>
                  <th className="px-5 py-4 font-semibold">Full Name</th>
                  <th className="px-5 py-4 font-semibold">Department</th>
                  <th className="px-5 py-4 font-semibold">Salary</th>
                  <th className="px-5 py-4 font-semibold">Supervisor</th>
                  <th className="px-5 py-4 text-center font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#edf0f4]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-[#6e7d91]"
                    >
                      Loading lecturers...
                    </td>
                  </tr>
                ) : filteredLecturers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-[#6e7d91]"
                    >
                      No lecturers found.
                    </td>
                  </tr>
                ) : (
                  filteredLecturers.map((lecturer) => (
                    <tr
                      key={lecturer.LecID}
                      className="transition hover:bg-[#f8fafc]"
                    >
                      <td className="px-5 py-4 font-medium text-[#3670b0]">
                        {lecturer.LecID}
                      </td>
                      <td className="px-5 py-4 font-medium text-[#1f2e40]">
                        {lecturer.LecName}
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {lecturer.Department?.DepName ?? lecturer.DepID}
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {Number(lecturer.LecSalary).toLocaleString("en-US")}
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {lecturer.Supervisor
                          ? lecturer.Supervisor.LecName
                          : "—"}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditForm(lecturer)}
                            title="Edit lecturer"
                            className="rounded-lg p-2 text-[#3670b0] transition hover:bg-blue-50"
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            onClick={() => handleDelete(lecturer.LecID)}
                            title="Delete lecturer"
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

          <div className="border-t border-[#e3e8f0] px-5 py-3 text-sm text-[#6e7d91]">
            Showing {filteredLecturers.length} of {lecturers.length} lecturers
          </div>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e3e8f0] px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#1f2e40]">
                  {editingLecturer ? "Edit Lecturer" : "Add New Lecturer"}
                </h2>
                <p className="mt-1 text-sm text-[#6e7d91]">
                  Enter the lecturer information below.
                </p>
              </div>
              <button
                onClick={closeForm}
                disabled={saving}
                className="rounded-lg p-2 text-[#6e7d91] hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle size={17} className="mt-0.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Lecturer ID <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  value={form.LecID}
                  disabled={!!editingLecturer}
                  onChange={(event) =>
                    setForm({ ...form, LecID: event.target.value })
                  }
                  placeholder="Enter lecturer ID"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:bg-gray-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  value={form.LecName}
                  onChange={(event) =>
                    setForm({ ...form, LecName: event.target.value })
                  }
                  placeholder="Enter lecturer name"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Department <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={form.DepID}
                  onChange={(event) =>
                    setForm({ ...form, DepID: event.target.value })
                  }
                  className="w-full rounded-lg border border-[#e3e8f0] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                >
                  <option value="">Select department</option>
                  {departments.map((department) => (
                    <option
                      key={department.DepID}
                      value={String(department.DepID)}
                    >
                      {department.DepName} ({department.DepID})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Salary <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  step="any"
                  value={form.LecSalary}
                  onChange={(event) =>
                    setForm({ ...form, LecSalary: event.target.value })
                  }
                  placeholder="Enter salary"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Supervisor
                </label>
                <select
                  value={form.LecSupervisor}
                  onChange={(event) =>
                    setForm({ ...form, LecSupervisor: event.target.value })
                  }
                  className="w-full rounded-lg border border-[#e3e8f0] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                >
                  <option value="">No supervisor</option>
                  {lecturers
                    .filter(
                      (lecturer) => lecturer.LecID !== form.LecID,
                    )
                    .map((lecturer) => (
                      <option key={lecturer.LecID} value={lecturer.LecID}>
                        {lecturer.LecName} ({lecturer.LecID})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-3 border-t border-[#e3e8f0] pt-4">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-lg border border-[#e3e8f0] px-4 py-2.5 text-sm font-medium text-[#526174] hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#3670b0] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2d6098] disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingLecturer
                      ? "Save Changes"
                      : "Add Lecturer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
