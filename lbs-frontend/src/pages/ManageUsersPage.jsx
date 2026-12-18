
import { useApp } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';

import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  Users,
  GraduationCap,
  Wrench,
  Shield,
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
  Eye,
  EyeOff
} from 'lucide-react';

import { toast } from 'sonner';
import { useState } from 'react';

const roleIcon = {
  faculty: GraduationCap,
  staff: Wrench,
  admin: Shield
};

const roleColor = {
  faculty: 'bg-primary/10 text-primary border-primary/20',
  staff: 'bg-warning/10 text-warning border-warning/20',
  admin: 'bg-success/10 text-success border-success/20'
};

const emptyForm = {
  name: '',
  email: '',
  phone: '',
  department: '',
  role: 'faculty',
  password: ''
};

export default function ManageUsersPage() {
  const {
    users = [],
    addUser,
    updateUser,
    deleteUser
  } = useApp();

  const { user: currentUser } = useAuth();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  const [form, setForm] = useState(emptyForm);

  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const filtered = users.filter(u => {
    const term = search.toLowerCase();

    const matchSearch =
      (u.name || '').toLowerCase().includes(term) ||
      (u.email || '').toLowerCase().includes(term) ||
      (u.department || '').toLowerCase().includes(term);

    const matchRole =
      roleFilter === 'all' || u.role === roleFilter;

    return matchSearch && matchRole;
  });

  const openAdd = () => {
    setEditingUser(null);
    setForm({ ...emptyForm });
    setShowPassword(false);
    setShowModal(true);
  };

  const openEdit = (u) => {
    setEditingUser(u);

    setForm({
      name: u.name || '',
      email: u.email || '',
      phone: u.phone || '',
      department: u.department || '',
      role: u.role || 'faculty',
      password: ''
    });

    setShowPassword(false);
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingUser(null);
    setForm({ ...emptyForm });
  };

  const handleSave = async () => {
    if (saving) return;

    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();
    const department = form.department.trim();
    const phone = form.phone.trim();

    if (!name || !email || !department) {
      toast.error(
        'Name, email, and department are required.'
      );
      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      toast.error('Please enter a valid email address.');
      return;
    }

    if (
      !['faculty', 'staff', 'admin'].includes(form.role)
    ) {
      toast.error('Please select a valid role.');
      return;
    }

    if (
      editingUser &&
      editingUser.id === currentUser?.id &&
      form.role !== 'admin'
    ) {
      toast.error(
        'You cannot remove your own administrator role.'
      );
      return;
    }

    // Password is required only for new users.
    if (!editingUser) {
      if (
        form.password.length < 12 ||
        form.password.length > 72
      ) {
        toast.error(
          'Password must contain 12 to 72 characters.'
        );
        return;
      }
    }

    const payload = {
      name,
      email,
      department,
      phone,
      role: form.role
    };

    if (!editingUser) {
      payload.password = form.password;
    }

    setSaving(true);

    try {
      let result;

      if (editingUser) {
        result = await updateUser(
          editingUser.id,
          payload
        );
      } else {
        result = await addUser(payload);
      }

      // Supports context functions that return
      // { success: false, error: "..." }.
      if (result?.success === false) {
        throw new Error(
          result.error || 'Operation failed'
        );
      }

      toast.success(
        editingUser
          ? 'User updated successfully.'
          : 'User added successfully.'
      );

      setShowModal(false);
      setEditingUser(null);
      setForm({ ...emptyForm });

    } catch (error) {
      toast.error(
        error.message ||
        'Unable to save user. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u) => {
    if (deletingId) return;

    if (u.id === currentUser?.id) {
      toast.error(
        'You cannot delete your own administrator account.'
      );
      return;
    }

    if (
      !window.confirm(
        `Remove ${u.name} from the system?`
      )
    ) {
      return;
    }

    setDeletingId(u.id);

    try {
      const result = await deleteUser(u.id);

      if (result?.success === false) {
        throw new Error(
          result.error || 'Unable to delete user'
        );
      }

      toast.success(
        `${u.name} has been removed.`
      );

    } catch (error) {
      toast.error(
        error.message ||
        'Unable to delete user.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">

      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-heading font-bold text-foreground">
            Manage Users
          </h1>

          <p className="text-sm text-muted-foreground mt-1">
            Faculty, staff & admin portfolios
          </p>
        </div>

        <Button
          onClick={openAdd}
          className="gradient-primary text-primary-foreground"
        >
          <Plus className="mr-2 h-4 w-4" />
          Add User
        </Button>
      </div>

      {/* FILTERS */}
      <div className="flex flex-col sm:flex-row gap-3">

        <Input
          placeholder="Search by name, email, department..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="flex-1"
        />

        <div className="flex gap-2 flex-wrap">
          {['all', 'faculty', 'staff', 'admin'].map(r => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                roleFilter === r
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-muted text-muted-foreground border-border hover:bg-accent'
              }`}
            >
              {r === 'all'
                ? `All (${users.length})`
                : `${
                    r.charAt(0).toUpperCase() +
                    r.slice(1)
                  } (${
                    users.filter(u => u.role === r).length
                  })`}
            </button>
          ))}
        </div>
      </div>

      {/* STATISTICS */}
      <div className="grid grid-cols-3 gap-3">

        {[
          {
            label: 'Faculty',
            count: users.filter(
              u => u.role === 'faculty'
            ).length,
            color: 'text-primary'
          },
          {
            label: 'Staff',
            count: users.filter(
              u => u.role === 'staff'
            ).length,
            color: 'text-warning'
          },
          {
            label: 'Admin',
            count: users.filter(
              u => u.role === 'admin'
            ).length,
            color: 'text-success'
          }
        ].map(s => (

          <Card
            key={s.label}
            className="shadow-card"
          >
            <CardContent className="p-4 text-center">

              <p
                className={`text-2xl font-heading font-bold ${s.color}`}
              >
                {s.count}
              </p>

              <p className="text-xs text-muted-foreground">
                {s.label}
              </p>

            </CardContent>
          </Card>

        ))}
      </div>

      {/* USER CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

        {filtered.map(u => {
          const Icon = roleIcon[u.role] || Users;

          return (
            <Card
              key={u.id}
              className="shadow-card hover:shadow-card-hover transition-shadow"
            >
              <CardContent className="p-4">

                <div className="flex items-start gap-3">

                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                      roleColor[u.role] ||
                      'bg-muted text-foreground'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>

                  <div className="min-w-0 flex-1">

                    <p className="text-sm font-semibold text-foreground truncate">
                      {u.name}
                    </p>

                    <p className="text-xs text-muted-foreground truncate">
                      {u.email}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      {u.department}
                    </p>

                    {u.phone && (
                      <p className="text-xs text-muted-foreground">
                        {u.phone}
                      </p>
                    )}

                    <Badge
                      variant="secondary"
                      className="mt-2 text-[10px] capitalize"
                    >
                      {u.role}
                    </Badge>

                  </div>

                  {/* ACTIONS */}
                  <div className="flex flex-col gap-1 shrink-0">

                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 hover:bg-primary/10"
                      onClick={() => openEdit(u)}
                      title="Edit user"
                    >
                      <Pencil className="h-3.5 w-3.5 text-primary" />
                    </Button>

                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 hover:bg-destructive/10"
                      onClick={() => handleDelete(u)}
                      disabled={deletingId === u.id}
                      title="Remove user"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>

                  </div>
                </div>

              </CardContent>
            </Card>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12">
          <Users className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground">
            No users found.
          </p>
        </div>
      )}

      {/* ADD / EDIT MODAL */}

      {showModal && (

        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={closeModal}
        >

          <div
            className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md p-6 animate-fade-in max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >

            <div className="flex items-center justify-between mb-5">

              <h2 className="text-lg font-heading font-bold text-foreground">
                {editingUser
                  ? 'Edit User'
                  : 'Add New User'}
              </h2>

              <Button
                variant="ghost"
                size="icon"
                onClick={closeModal}
                disabled={saving}
              >
                <X className="h-4 w-4" />
              </Button>

            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                handleSave();
              }}
            >

              <div className="space-y-4">

                {/* NAME */}
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 block">
                    Full Name *
                  </label>

                  <Input
                    value={form.name}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        name: e.target.value
                      }))
                    }
                    placeholder="Dr. John Doe"
                    required
                  />
                </div>

                {/* EMAIL */}
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 block">
                    Email *
                  </label>

                  <Input
                    type="email"
                    value={form.email}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        email: e.target.value
                      }))
                    }
                    placeholder="john@example.com"
                    required
                  />
                </div>

                {/* DEPARTMENT */}
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 block">
                    Department *
                  </label>

                  <Input
                    value={form.department}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        department: e.target.value
                      }))
                    }
                    placeholder="Computer Science"
                    required
                  />
                </div>

                {/* PHONE */}
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 block">
                    Phone
                  </label>

                  <Input
                    value={form.phone}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        phone: e.target.value
                      }))
                    }
                    placeholder="+91 98765 43210"
                  />
                </div>

                {/* ROLE */}
                <div>

                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 block">
                    Role *
                  </label>

                  <div className="flex gap-2">

                    {['faculty', 'staff', 'admin'].map(r => (

                      <button
                        key={r}
                        type="button"
                        onClick={() =>
                          setForm(f => ({
                            ...f,
                            role: r
                          }))
                        }
                        className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors capitalize ${
                          form.role === r
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-muted text-muted-foreground border-border hover:bg-accent'
                        }`}
                      >
                        {r}
                      </button>

                    ))}

                  </div>

                </div>

                {/* PASSWORD - ADD USER ONLY */}
                {!editingUser && (

                  <div>

                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 block">
                      Initial Password *
                    </label>

                    <div className="relative">

                      <Input
                        type={
                          showPassword
                            ? 'text'
                            : 'password'
                        }
                        value={form.password}
                        onChange={e =>
                          setForm(f => ({
                            ...f,
                            password: e.target.value
                          }))
                        }
                        placeholder="Minimum 12 characters"
                        autoComplete="new-password"
                        minLength={12}
                        maxLength={72}
                        required
                        className="pr-10"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowPassword(v => !v)
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        aria-label={
                          showPassword
                            ? 'Hide password'
                            : 'Show password'
                        }
                      >
                        {showPassword
                          ? <EyeOff className="h-4 w-4" />
                          : <Eye className="h-4 w-4" />}
                      </button>

                    </div>

                    <p className="text-xs text-muted-foreground mt-1">
                      Use a unique password of 12–72 characters.
                      Share it securely with the new user.
                    </p>

                  </div>

                )}

              </div>

              {/* MODAL BUTTONS */}
              <div className="flex gap-3 mt-6">

                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  disabled={saving}
                  className="flex-1 gradient-primary text-primary-foreground"
                >
                  <Check className="mr-2 h-4 w-4" />

                  {saving
                    ? 'Saving...'
                    : editingUser
                      ? 'Update User'
                      : 'Add User'}
                </Button>

              </div>

            </form>

          </div>

        </div>

      )}

    </div>
  );
}
