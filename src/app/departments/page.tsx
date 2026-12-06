
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import AppShell from "@/components/app-shell";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activity";
import {
  Search,
  Building2,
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
  DepLocation: string | null;
};

const emptyForm = {
  DepID: "",
  DepName: "",
  DepLocation: "",
};

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<string | null>(null);

  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Fetch departments
  async function fetchDepartments() {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("Department")
      .select("DepID, DepName, DepLocation")
      .order("DepID", { ascending: true });

    if (error) {
      setError(error.message);
      setDepartments([]);
    } else {
      setDepartments((data ?? []) as Department[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    fetchDepartments();
  }, []);

  // Search departments
  const filteredDepartments = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return departments;

    return departments.filter((department) =>
      [
        department.DepID,
        department.DepName,
        department.DepLocation,
      ]
        .filter(Boolean)
        .some((value) =>
          String(value).toLowerCase().includes(keyword)
        )
    );
  }, [departments, search]);

  // Update form
  function updateForm(
    field: keyof typeof emptyForm,
    value: string
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // Open Add form
  function openAddForm() {
    setEditingDepartment(null);
    setForm(emptyForm);
    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  // Open Edit form
  function openEditForm(department: Department) {
    setEditingDepartment(String(department.DepID));

    setForm({
      DepID: String(department.DepID),
      DepName: department.DepName,
      DepLocation: department.DepLocation ?? "",
    });

    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  // Close form
  function closeForm() {
    setShowForm(false);
    setEditingDepartment(null);
    setForm(emptyForm);
    setFormError("");
  }

  // Create or Update Department
  async function handleSubmitDepartment(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setFormError("");
    setSuccessMessage("");

    if (!form.DepID.trim() || !form.DepName.trim()) {
      setFormError("Department ID and Department Name are required.");
      return;
    }

    const departmentData = {
      DepName: form.DepName.trim(),
      DepLocation: form.DepLocation.trim() || null,
    };

    setSaving(true);

    let submitError = null;

    if (editingDepartment !== null) {
      const { error } = await supabase
        .from("Department")
        .update(departmentData)
        .eq("DepID", editingDepartment);

      submitError = error;
    } else {
      const { error } = await supabase
        .from("Department")
        .insert([
          {
            DepID: form.DepID.trim(),
            ...departmentData,
          },
        ]);

      submitError = error;
    }

    if (submitError) {
      setSaving(false);
      setFormError(submitError.message);
      return;
    }

    // Save activity history
    const wasEditing = editingDepartment !== null;
    const departmentId = wasEditing
      ? editingDepartment!
      : form.DepID.trim();

    await logActivity({
      action: wasEditing ? "Updated" : "Added",
      entityType: "Department",
      recordId: departmentId,
      description: wasEditing
        ? `Updated department ${form.DepName.trim()}`
        : `Added department ${form.DepName.trim()}`,
    });

    setSaving(false);

    closeForm();

    setSuccessMessage(
      wasEditing
        ? "Department updated successfully."
        : "Department created successfully."
    );

    await fetchDepartments();
  }

  // Delete Department
  async function handleDeleteDepartment(departmentId: string | number) {
    const confirmed = window.confirm(
      `Are you sure you want to delete department ${departmentId}?`
    );

    if (!confirmed) return;

    setSuccessMessage("");

    const { error } = await supabase
      .from("Department")
      .delete()
      .eq("DepID", departmentId);

    if (error) {
      window.alert(
        `Unable to delete department: ${error.message}`
      );
      return;
    }

    // Save activity history
    await logActivity({
      action: "Deleted",
      entityType: "Department",
      recordId: departmentId,
      description: `Deleted department ${departmentId}`,
    });

    setSuccessMessage("Department deleted successfully.");

    await fetchDepartments();
  }

  return (
    <AppShell title="Departments">
      <div className="min-h-screen bg-[#f6f8fb] p-8">
        <div className="mx-auto max-w-[1400px] space-y-6">

          {/* Page Header */}
          <section className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold text-[#1f2e40]">
                Department Management
              </h2>
              <p className="mt-1 text-sm text-[#6e7d91]">
                View and manage university departments.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={fetchDepartments}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg border border-[#dce3ec] bg-white px-4 py-2.5 text-sm font-medium text-[#34465c] hover:bg-[#f8fafc] disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh
              </button>

              <button
                onClick={openAddForm}
                className="inline-flex items-center gap-2 rounded-lg bg-[#3670b0] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2d6098]"
              >
                <Plus size={17} />
                Add Department
              </button>
            </div>
          </section>

          {/* Success Message */}
          {successMessage && (
            <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
              {successMessage}
            </div>
          )}

          {/* Statistics */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-[#6e7d91]">
                    Total Departments
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-[#1f2e40]">
                    {loading ? "—" : departments.length}
                  </p>
                </div>

                <div className="rounded-lg bg-[#edf4fc] p-3 text-[#3670b0]">
                  <Building2 size={23} />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
              <p className="text-sm text-[#6e7d91]">
                Matching Records
              </p>
              <p className="mt-2 text-3xl font-semibold text-[#1f2e40]">
                {loading ? "—" : filteredDepartments.length}
              </p>
            </div>
          </section>

          {/* Department Table */}
          <section className="overflow-hidden rounded-xl border border-[#e3e8f0] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e8f0] p-5">
              <div>
                <h3 className="font-semibold text-[#1f2e40]">
                  Department Records
                </h3>
                <p className="mt-1 text-sm text-[#6e7d91]">
                  Department information retrieved from Supabase.
                </p>
              </div>

              <div className="relative w-full sm:w-80">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8a98a9]"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by ID, name, location..."
                  className="w-full rounded-lg border border-[#dce3ec] py-2.5 pl-10 pr-4 text-sm text-[#1f2e40] outline-none focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10"
                />
              </div>
            </div>

            {error && (
              <div className="m-5 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">
                    Unable to load department records
                  </p>
                  <p className="mt-1">{error}</p>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-[#f8fafc] text-xs uppercase tracking-wide text-[#6e7d91]">
                  <tr>
                    <th className="px-5 py-4 font-semibold">
                      Department ID
                    </th>
                    <th className="px-5 py-4 font-semibold">
                      Department Name
                    </th>
                    <th className="px-5 py-4 font-semibold">
                      Location
                    </th>
                    <th className="px-5 py-4 text-center font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#edf0f4]">
                  {loading ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-5 py-12 text-center text-[#6e7d91]"
                      >
                        Loading department records...
                      </td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-5 py-12 text-center text-[#6e7d91]"
                      >
                        Please check your Supabase connection and refresh.
                      </td>
                    </tr>
                  ) : filteredDepartments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-5 py-12 text-center text-[#6e7d91]"
                      >
                        {departments.length === 0
                          ? "No department records found."
                          : "No departments match your search."}
                      </td>
                    </tr>
                  ) : (
                    filteredDepartments.map((department) => (
                      <tr
                        key={String(department.DepID)}
                        className="transition-colors hover:bg-[#f8fafc]"
                      >
                        <td className="px-5 py-4 font-medium text-[#3670b0]">
                          {department.DepID}
                        </td>

                        <td className="px-5 py-4 font-medium text-[#1f2e40]">
                          {department.DepName}
                        </td>

                        <td className="px-5 py-4 text-[#526276]">
                          {department.DepLocation || "—"}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditForm(department)}
                              className="rounded-lg p-2 text-[#3670b0] hover:bg-[#edf4fc]"
                              aria-label="Edit department"
                              title="Edit department"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteDepartment(department.DepID)
                              }
                              className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                              aria-label="Delete department"
                              title="Delete department"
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

            <div className="border-t border-[#e3e8f0] px-5 py-4 text-sm text-[#6e7d91]">
              Showing {loading ? 0 : filteredDepartments.length} of{" "}
              {loading ? 0 : departments.length} department records
            </div>
          </section>
        </div>

        {/* Add / Edit Department Modal */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#132f4d]/40 p-4">
            <div className="w-full max-w-xl rounded-xl bg-white shadow-xl">

              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-[#e3e8f0] px-6 py-5">
                <div>
                  <h3 className="text-lg font-semibold text-[#1f2e40]">
                    {editingDepartment
                      ? "Edit Department"
                      : "Add New Department"}
                  </h3>

                  <p className="mt-1 text-sm text-[#6e7d91]">
                    {editingDepartment
                      ? "Update department information."
                      : "Enter the department information."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeForm}
                  className="rounded-lg p-2 text-[#6e7d91] hover:bg-[#f1f4f8]"
                  aria-label="Close form"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Form */}
              <form
                onSubmit={handleSubmitDepartment}
                className="space-y-5 p-6"
              >
                {formError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    <AlertCircle size={17} className="mt-0.5 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-[#34465c]">
                      Department ID *
                    </span>

                    <input
                      required
                      disabled={editingDepartment !== null}
                      value={form.DepID}
                      onChange={(e) =>
                        updateForm("DepID", e.target.value)
                      }
                      placeholder="Enter department ID"
                      className="w-full rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-[#34465c]">
                      Department Name *
                    </span>

                    <input
                      required
                      value={form.DepName}
                      onChange={(e) =>
                        updateForm("DepName", e.target.value)
                      }
                      placeholder="Enter department name"
                      className="w-full rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-[#34465c]">
                      Location
                    </span>

                    <input
                      value={form.DepLocation}
                      onChange={(e) =>
                        updateForm("DepLocation", e.target.value)
                      }
                      placeholder="Enter department location"
                      className="w-full rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                    />
                  </label>
                </div>

                {/* Form Actions */}
                <div className="flex flex-wrap justify-end gap-3 border-t border-[#edf0f4] pt-5">
                  <button
                    type="button"
                    onClick={closeForm}
                    className="rounded-lg border border-[#dce3ec] px-5 py-2.5 text-sm font-medium text-[#526276] hover:bg-[#f8fafc]"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#3670b0] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2d6098] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Plus size={16} />
                    {saving
                      ? "Saving..."
                      : editingDepartment
                        ? "Save Changes"
                        : "Create Department"}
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
