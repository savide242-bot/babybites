import { useEffect, useState, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { formatDistanceToNow, differenceInMonths } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { 
  Search, Filter, Bell, BellOff, RefreshCw, ChevronLeft, ChevronRight,
  MoreHorizontal, Ban, Trash2, Shield, ShieldOff, Send, UserX, Baby, Eye, Clock, Globe, CheckCircle2,
  UserPlus, Gift, Sparkles, KeyRound, Mail, ChefHat, Heart
} from 'lucide-react';
import BatchImportMothersModal, { INITIAL_FORM_MOTHERS } from './BatchImportMothersModal';
import { getRecipeTitle } from '@/utils/recipeLookup';

interface UserProfile {
  id: string;
  email?: string;
  full_name: string;
  mother_name: string | null;
  baby_name: string | null;
  baby_birth_date: string | null;
  created_at: string;
  dietary_preferences: string[] | null;
  timezone: string | null;
  is_banned?: boolean;
  banned_reason?: string | null;
  last_login?: string;
  last_active?: string;
  total_sessions?: number;
  total_active_minutes?: number;
  preparedCount?: number;
  device_info?: string;
  hasPush?: boolean;
  isAdmin?: boolean;
  recipeViewCount?: number;
  is_verified?: boolean;
  subscription_plan?: string | null;
  subscription_expires_at?: string | null;
  is_vip?: boolean;
}

const ITEMS_PER_PAGE = 15;

const UserManagement = () => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [pushFilter, setPushFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  
  const [banDialogOpen, setBanDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [notifyDialogOpen, setNotifyDialogOpen] = useState(false);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [addMotherDialogOpen, setAddMotherDialogOpen] = useState(false);
  
  // Add Mother Form State (Day 20 VIP Free Trial)
  const [newMotherEmail, setNewMotherEmail] = useState('');
  const [newMotherName, setNewMotherName] = useState('');
  const [newMotherBabyName, setNewMotherBabyName] = useState('');
  const [newMotherTrialDays, setNewMotherTrialDays] = useState('7');
  const [newMotherPassword, setNewMotherPassword] = useState('');
  const [newMotherCustomMessage, setNewMotherCustomMessage] = useState('');
  const [addMotherLoading, setAddMotherLoading] = useState(false);
  const [batchImportOpen, setBatchImportOpen] = useState(false);

  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [userRecipeViews, setUserRecipeViews] = useState<any[]>([]);
  const [userActivity, setUserActivity] = useState<any[]>([]);
  const [userCookedMeals, setUserCookedMeals] = useState<any[]>([]);
  const [userFavorites, setUserFavorites] = useState<any[]>([]);
  const [banReason, setBanReason] = useState('');
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyBody, setNotifyBody] = useState('');
  const [notifyChannel, setNotifyChannel] = useState<'both' | 'email' | 'push'>('both');
  const [actionLoading, setActionLoading] = useState(false);
  
  const { toast } = useToast();

  const fetchUsers = async () => {
    try {
      const [profilesRes, sessionsRes, pushSubsRes, adminRolesRes, recipeViewsRes, badgesRes, preparedMealsRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('user_sessions').select('*'),
        supabase.from('push_subscriptions').select('user_id'),
        supabase.from('user_roles').select('user_id').eq('role', 'admin'),
        supabase.from('recipe_views').select('user_id'),
        supabase.from('user_badges').select('user_id').eq('badge_id', 'verified_mother_badge'),
        supabase.from('meal_plans').select('user_id').eq('prepared', true),
      ]);

      if (profilesRes.error) throw profilesRes.error;

      const pushUserIds = new Set(pushSubsRes.data?.map(p => p.user_id) || []);
      const adminUserIds = new Set(adminRolesRes.data?.map(r => r.user_id) || []);
      const verifiedUserIds = new Set(badgesRes.data?.map(b => b.user_id) || []);
      
      // Count recipe views and prepared meals per user
      const viewCounts: Record<string, number> = {};
      recipeViewsRes.data?.forEach(v => { viewCounts[v.user_id] = (viewCounts[v.user_id] || 0) + 1; });

      const preparedCounts: Record<string, number> = {};
      preparedMealsRes.data?.forEach(m => { preparedCounts[m.user_id] = (preparedCounts[m.user_id] || 0) + 1; });

      const knownEmailsByName: Record<string, string> = {};
      INITIAL_FORM_MOTHERS.forEach(m => {
        knownEmailsByName[m.name.trim().toLowerCase()] = m.email.trim().toLowerCase();
      });

      const usersWithData = profilesRes.data?.map(profile => {
        const session = sessionsRes.data?.find(s => s.user_id === profile.id);
        const resolvedEmail = 
          (profile as any).email ||
          knownEmailsByName[profile.full_name?.trim().toLowerCase()] ||
          knownEmailsByName[profile.mother_name?.trim().toLowerCase()] ||
          undefined;

        const hasBabyData = Boolean(profile.baby_name || profile.baby_birth_date);
        const fallbackActive = hasBabyData ? profile.updated_at : undefined;

        return {
          ...profile,
          email: resolvedEmail,
          last_login: session?.last_login || fallbackActive,
          last_active: session?.last_active || fallbackActive,
          total_sessions: Math.max(session?.total_sessions || 0, hasBabyData ? 1 : 0),
          total_active_minutes: Number((session as any)?.total_active_minutes || 0),
          preparedCount: preparedCounts[profile.id] || 0,
          device_info: session?.device_info,
          hasPush: pushUserIds.has(profile.id),
          isAdmin: adminUserIds.has(profile.id),
          recipeViewCount: viewCounts[profile.id] || 0,
          is_verified: verifiedUserIds.has(profile.id) || !!(profile.baby_name && profile.mother_name),
        };
      }) || [];

      usersWithData.sort((a, b) => {
        if (a.last_active && b.last_active) return new Date(b.last_active).getTime() - new Date(a.last_active).getTime();
        if (a.last_active) return -1;
        if (b.last_active) return 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      setUsers(usersWithData);
    } catch (error) {
      console.error('Error fetching users:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { fetchUsers(); }, []);

  const openUserDetail = async (user: UserProfile) => {
    setSelectedUser(user);
    setDetailDialogOpen(true);
    
    // Fetch user's recipe views, activity, prepared meals, and favorites in parallel
    const [viewsRes, activityRes, mealsRes, favsRes] = await Promise.all([
      supabase.from('recipe_views').select('recipe_id, viewed_at').eq('user_id', user.id).order('viewed_at', { ascending: false }).limit(50),
      supabase.from('activity_logs').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(40),
      supabase.from('meal_plans').select('id, recipe_id, meal_type, day_of_week, prepared, updated_at').eq('user_id', user.id).eq('prepared', true),
      supabase.from('favorite_recipes').select('recipe_id, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
    ]);
    setUserRecipeViews(viewsRes.data || []);
    setUserActivity(activityRes.data || []);
    setUserCookedMeals(mealsRes.data || []);
    setUserFavorites(favsRes.data || []);
  };

  const executeAdminAction = async (action: string, targetUserId: string, extra?: any) => {
    setActionLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-actions', {
        body: { action, targetUserId, ...extra }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: '✅ Success', description: data.message || 'Action completed' });
      fetchUsers();
      return true;
    } catch (error: any) {
      toast({ title: 'Error', description: error.message || 'Action failed', variant: 'destructive' });
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const handleBan = async () => {
    if (!selectedUser) return;
    const success = await executeAdminAction('ban_user', selectedUser.id, { reason: banReason });
    if (success) { setBanDialogOpen(false); setBanReason(''); setSelectedUser(null); }
  };

  const handleAddMother = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMotherEmail || !newMotherEmail.includes('@')) {
      toast({ title: 'Validation Error', description: 'Please enter a valid email address.', variant: 'destructive' });
      return;
    }
    setAddMotherLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-actions', {
        body: {
          action: 'create_trial_user',
          email: newMotherEmail.trim().toLowerCase(),
          motherName: newMotherName.trim() || 'Loving Mother',
          babyName: newMotherBabyName.trim() || undefined,
          trialDays: Number(newMotherTrialDays || 7),
          customPassword: newMotherPassword.trim() || undefined,
          customMessage: newMotherCustomMessage.trim() || undefined,
        }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({
        title: '🎉 Mother Added Successfully!',
        description: data.message || `Account created for ${newMotherEmail} with ${newMotherTrialDays} days free access. Welcome email sent with credentials!`,
      });

      setAddMotherDialogOpen(false);
      setNewMotherEmail('');
      setNewMotherName('');
      setNewMotherBabyName('');
      setNewMotherTrialDays('7');
      setNewMotherPassword('');
      setNewMotherCustomMessage('');
      fetchUsers();
    } catch (err: any) {
      toast({ title: 'Error Adding Mother', description: err.message || 'Failed to create user', variant: 'destructive' });
    } finally {
      setAddMotherLoading(false);
    }
  };

  const handleUnban = async (userId: string) => { await executeAdminAction('unban_user', userId); };
  const handleDelete = async () => {
    if (!selectedUser) return;
    const success = await executeAdminAction('delete_user', selectedUser.id);
    if (success) { setDeleteDialogOpen(false); setSelectedUser(null); }
  };
  const handlePromote = async (userId: string) => { await executeAdminAction('promote_admin', userId); };
  const handleDemote = async (userId: string) => { await executeAdminAction('demote_admin', userId); };

  const handleToggleVerified = async (targetUser: UserProfile) => {
    setActionLoading(true);
    try {
      if (targetUser.is_verified) {
        await supabase.from('user_badges').delete().eq('user_id', targetUser.id).eq('badge_id', 'verified_mother_badge');
        toast({ title: 'Status Updated', description: 'Mother verification removed.' });
      } else {
        await supabase.from('user_badges').insert({ user_id: targetUser.id, badge_id: 'verified_mother_badge' });
        toast({ title: 'Status Updated', description: 'Mother verified successfully! ✨' });
      }
      await fetchUsers();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to update verification status', variant: 'destructive' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendNotification = async () => {
    if (!selectedUser || !notifyTitle || !notifyBody) return;
    setActionLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('notify-all-users', {
        body: {
          targetUserId: selectedUser.id,
          channel: notifyChannel,
          title: notifyTitle,
          body: notifyBody,
          action_url: '/',
        }
      });
      if (error) throw error;
      toast({
        title: '✅ Notification Sent',
        description: `Delivered to ${selectedUser.full_name || 'mother'} via ${notifyChannel === 'both' ? 'Push & Email' : notifyChannel === 'email' ? 'Email (Resend)' : 'Web Push'}.`
      });
      setNotifyDialogOpen(false);
      setNotifyTitle('');
      setNotifyBody('');
      setSelectedUser(null);
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to dispatch notification', variant: 'destructive' });
    } finally {
      setActionLoading(false);
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter(user => {
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch = !searchTerm || 
        user.full_name?.toLowerCase().includes(searchLower) ||
        user.mother_name?.toLowerCase().includes(searchLower) ||
        user.baby_name?.toLowerCase().includes(searchLower) ||
        (user.email && user.email.toLowerCase().includes(searchLower));

      const lastActive = user.last_active ? new Date(user.last_active) : null;
      const minutesSinceActive = lastActive ? Math.floor((Date.now() - lastActive.getTime()) / (1000 * 60)) : null;
      const isOnlineNow = minutesSinceActive !== null && minutesSinceActive < 5;
      const isActive = minutesSinceActive !== null && minutesSinceActive < 60 * 24;
      
      const matchesStatus = statusFilter === 'all' ||
        (statusFilter === 'online' && isOnlineNow) ||
        (statusFilter === 'active' && isActive) ||
        (statusFilter === 'trial' && (user.is_vip || user.subscription_plan === 'trial')) ||
        (statusFilter === 'inactive' && !isActive) ||
        (statusFilter === 'banned' && user.is_banned);

      const matchesPush = pushFilter === 'all' ||
        (pushFilter === 'enabled' && user.hasPush) ||
        (pushFilter === 'disabled' && !user.hasPush);

      return matchesSearch && matchesStatus && matchesPush;
    });
  }, [users, searchTerm, statusFilter, pushFilter]);

  const totalPages = Math.ceil(filteredUsers.length / ITEMS_PER_PAGE);
  const paginatedUsers = filteredUsers.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  const onlineCount = users.filter(u => {
    const la = u.last_active ? new Date(u.last_active) : null;
    return la && Math.floor((Date.now() - la.getTime()) / 60000) < 5;
  }).length;

  const vipCount = users.filter(u => u.is_vip || u.subscription_plan === 'trial').length;

  useEffect(() => { setCurrentPage(1); }, [searchTerm, statusFilter, pushFilter]);

  if (loading) return <Skeleton className="h-96 w-full" />;

  const getBabyAge = (birthDate: string | null) => {
    if (!birthDate) return null;
    const months = differenceInMonths(new Date(), new Date(birthDate));
    return months;
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <CardTitle className="flex items-center gap-2 flex-wrap text-base">
              User Management
              <Badge variant="outline" className="text-xs">{filteredUsers.length}/{users.length}</Badge>
              {vipCount > 0 && (
                <Badge className="bg-amber-500/10 text-amber-700 border-amber-500/20 text-xs">
                  🎁 {vipCount} VIP Trials
                </Badge>
              )}
              {onlineCount > 0 && (
                <Badge className="bg-green-500/10 text-green-600 border-green-500/20">
                  <span className="inline-flex h-2 w-2 rounded-full bg-green-500 animate-pulse mr-1" />
                  {onlineCount} online
                </Badge>
              )}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2 mt-2 sm:mt-0">
              <Button 
                onClick={() => setAddMotherDialogOpen(true)} 
                size="sm"
                className="bg-[#1E5E3A] hover:bg-[#16482c] text-white shadow-xs font-semibold text-xs h-9 px-3 rounded-xl flex items-center gap-1.5"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Mother</span>
              </Button>
              <Button 
                onClick={() => setBatchImportOpen(true)} 
                size="sm"
                variant="outline"
                className="border-emerald-600/50 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950 font-semibold text-xs h-9 px-3 rounded-xl flex items-center gap-1.5 shadow-2xs"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                <span>Batch Import (31)</span>
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => { setRefreshing(true); fetchUsers(); }} 
                disabled={refreshing}
                className="h-9 px-3 rounded-xl text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 mt-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search name, mother, baby, email..." 
                value={searchTerm} 
                onChange={(e) => setSearchTerm(e.target.value)} 
                className="pl-9 h-10 rounded-xl" 
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:w-auto">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-36 h-10 rounded-xl text-xs"><Filter className="h-3.5 w-3.5 mr-1.5" /><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="online">🟢 Online</SelectItem>
                  <SelectItem value="active">Active (24h)</SelectItem>
                  <SelectItem value="trial">🎁 7-Day VIP</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="banned">🚫 Banned</SelectItem>
                </SelectContent>
              </Select>
              <Select value={pushFilter} onValueChange={setPushFilter}>
                <SelectTrigger className="w-full sm:w-36 h-10 rounded-xl text-xs"><Bell className="h-3.5 w-3.5 mr-1.5" /><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Push</SelectItem>
                  <SelectItem value="enabled">With Push</SelectItem>
                  <SelectItem value="disabled">No Push</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {/* Mobile Responsive Cards View (< md) */}
          <div className="block md:hidden space-y-3">
            {paginatedUsers.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground bg-stone-50 dark:bg-stone-900 rounded-2xl border border-dashed border-stone-200 dark:border-stone-800 text-sm">
                No users found
              </div>
            ) : (
              paginatedUsers.map((user) => {
                const lastActive = user.last_active ? new Date(user.last_active) : null;
                const minutesSinceActive = lastActive ? Math.floor((Date.now() - lastActive.getTime()) / 60000) : null;
                const isOnlineNow = minutesSinceActive !== null && minutesSinceActive < 5;
                const isActive = minutesSinceActive !== null && minutesSinceActive < 60 * 24;
                const babyAge = getBabyAge(user.baby_birth_date);

                return (
                  <div
                    key={user.id}
                    onClick={() => openUserDetail(user)}
                    className={`rounded-2xl p-4 border transition-all cursor-pointer shadow-xs ${
                      user.is_banned
                        ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900'
                        : 'bg-white dark:bg-stone-900 border-stone-200/80 dark:border-stone-800 hover:border-emerald-500/40'
                    }`}
                  >
                    {/* Top Row: Badges & Dropdown */}
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isOnlineNow ? (
                          <Badge className="bg-green-500/10 text-green-600 border-green-500/20 text-[10px] font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse mr-1" />
                            Online
                          </Badge>
                        ) : isActive ? (
                          <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-700 bg-emerald-50/50">
                            Active (24h)
                          </Badge>
                        ) : lastActive ? (
                          <Badge variant="secondary" className="text-[10px]">
                            {formatDistanceToNow(lastActive, { addSuffix: true })}
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px] text-stone-400">
                            Never Logged In
                          </Badge>
                        )}

                        {(user.is_vip || user.subscription_plan === 'trial') && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                            🎁 7-Day VIP
                          </span>
                        )}
                        {(user.subscription_plan === 'lifetime' || user.subscription_plan === 'annual' || user.subscription_plan === 'monthly') && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-[#1E5E3A] border border-emerald-500/20">
                            🥑 Lifetime VIP
                          </span>
                        )}
                        {user.is_banned && (
                          <Badge variant="destructive" className="text-[10px]">
                            🚫 Banned
                          </Badge>
                        )}
                      </div>

                      {/* Dropdown Menu */}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full text-stone-400 hover:text-stone-700"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48 rounded-xl text-xs" onClick={(e) => e.stopPropagation()}>
                          <DropdownMenuItem onClick={() => openUserDetail(user)}>
                            <Eye className="h-4 w-4 mr-2" /> View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleToggleVerified(user)}>
                            <CheckCircle2 className="h-4 w-4 mr-2 text-emerald-600" />
                            {user.is_verified ? "Remove Verification" : "Verify as Mother"}
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => { setSelectedUser(user); setNotifyDialogOpen(true); }}>
                            <Send className="h-4 w-4 mr-2" /> Send Notification
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => extendVIPTrial(user.id)}>
                            <Gift className="h-4 w-4 mr-2 text-amber-600" /> Extend VIP (+7d)
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {user.is_banned ? (
                            <DropdownMenuItem onClick={() => handleUnban(user.id)}>
                              <UserX className="h-4 w-4 mr-2" /> Unban
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => { setSelectedUser(user); setBanDialogOpen(true); }} className="text-amber-600">
                              <Ban className="h-4 w-4 mr-2" /> Ban
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => { setSelectedUser(user); setDeleteDialogOpen(true); }} className="text-red-600">
                            <Trash2 className="h-4 w-4 mr-2" /> Delete Account
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {/* User Profile Info */}
                    <div className="space-y-1 mb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full bg-[#E8F3ED] text-[#1E5E3A] font-bold flex items-center justify-center text-sm shrink-0 border border-emerald-600/20">
                          {user.full_name?.charAt(0)?.toUpperCase() || 'M'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-sm text-stone-900 dark:text-white flex items-center gap-1.5 truncate">
                            {user.full_name}
                            {user.is_verified && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 fill-emerald-100 shrink-0" />}
                            {user.isAdmin && <Shield className="h-3 w-3 text-purple-500 shrink-0" />}
                          </h4>
                          {user.email && (
                            <p className="text-[11px] text-stone-500 font-mono truncate">
                              ✉️ {user.email}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Baby tag */}
                      <div className="flex items-center gap-2 pt-1 flex-wrap">
                        {user.baby_name && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-[11px] font-medium text-stone-700 dark:text-stone-300">
                            👶 {user.baby_name} {babyAge ? `(${babyAge}m old)` : ''}
                          </span>
                        )}
                        {user.mother_name && user.mother_name !== user.full_name && (
                          <span className="text-[11px] text-stone-400 truncate">
                            👩 Mom: {user.mother_name}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Activity 3-stat Grid */}
                    <div className="grid grid-cols-3 gap-1.5 p-2 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/60 dark:border-stone-700/60 text-center mb-2.5">
                      <div>
                        <p className="text-[9px] text-stone-400 uppercase font-bold tracking-wider">Sessions</p>
                        <p className="text-xs font-bold text-stone-800 dark:text-stone-200">
                          {user.total_sessions || 0}
                          <span className="text-[10px] font-normal text-stone-500 ml-0.5">
                            ({user.total_active_minutes || 0}m)
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] text-stone-400 uppercase font-bold tracking-wider">Recipes</p>
                        <p className="text-xs font-bold text-stone-800 dark:text-stone-200">
                          {user.recipeViewCount || 0}
                          <span className="text-[10px] font-normal text-stone-500 ml-0.5">seen</span>
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] text-stone-400 uppercase font-bold tracking-wider">Cooked</p>
                        <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          {user.preparedCount || 0}
                          <span className="text-[10px] font-normal text-stone-500 ml-0.5">meals</span>
                        </p>
                      </div>
                    </div>

                    {/* Footer: Push & Details link */}
                    <div className="flex items-center justify-between pt-1 border-t border-stone-100 dark:border-stone-800 text-[11px]">
                      <div className="flex items-center gap-1.5 text-stone-500">
                        {user.hasPush ? (
                          <span className="text-emerald-600 font-semibold flex items-center gap-1">
                            <Bell className="w-3 h-3" /> Push Active
                          </span>
                        ) : (
                          <span className="text-stone-400 flex items-center gap-1">
                            <BellOff className="w-3 h-3" /> No Push
                          </span>
                        )}
                        <span>•</span>
                        <span>Joined {new Date(user.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                      </div>

                      <span className="text-[#1E5E3A] font-bold flex items-center gap-0.5">
                        Details →
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block rounded-xl border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Baby</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Push</TableHead>
                  <TableHead>Activity</TableHead>
                  <TableHead>Registered</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedUsers.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No users found</TableCell></TableRow>
                ) : (
                  paginatedUsers.map((user) => {
                    const lastActive = user.last_active ? new Date(user.last_active) : null;
                    const minutesSinceActive = lastActive ? Math.floor((Date.now() - lastActive.getTime()) / 60000) : null;
                    const isOnlineNow = minutesSinceActive !== null && minutesSinceActive < 5;
                    const isActive = minutesSinceActive !== null && minutesSinceActive < 60 * 24;
                    const babyAge = getBabyAge(user.baby_birth_date);
                    
                    return (
                      <TableRow key={user.id} className={`cursor-pointer hover:bg-muted/50 ${user.is_banned ? 'bg-red-50/50 dark:bg-red-950/20' : ''}`} onClick={() => openUserDetail(user)}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {isOnlineNow && <span className="inline-flex h-2 w-2 rounded-full bg-green-500 animate-pulse" />}
                            <div>
                              <div className="font-medium text-sm flex items-center gap-1.5">
                                {user.full_name}
                                {user.is_verified && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 fill-emerald-100" title="Verified Mother" />}
                                {user.isAdmin && <Shield className="h-3 w-3 text-purple-500" />}
                                {user.is_banned && <Ban className="h-3 w-3 text-red-500" />}
                              </div>
                              {user.email && (
                                <div className="text-[11px] text-stone-500 font-mono flex items-center gap-1">
                                  <span>✉️</span> {user.email}
                                </div>
                              )}
                              {(user.is_vip || user.subscription_plan === 'trial') && (
                                <div className="mt-1 flex items-center gap-1">
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                    🎁 7-Day VIP Trial
                                    {user.subscription_expires_at && (
                                      <span className="text-[9px] opacity-80 font-normal">
                                        (until {new Date(user.subscription_expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})
                                      </span>
                                    )}
                                  </span>
                                </div>
                              )}
                              {user.mother_name && user.mother_name !== user.full_name && (
                                <div className="text-[10px] text-muted-foreground">👩 {user.mother_name}</div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs space-y-0.5">
                            {user.baby_name && <div className="font-medium">👶 {user.baby_name}</div>}
                            {babyAge !== null && (
                              <div className="text-muted-foreground">{babyAge}m old</div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {isOnlineNow ? (
                            <Badge className="bg-green-500/10 text-green-600 border-green-500/20 text-[10px]">🟢 Online</Badge>
                          ) : isActive ? (
                            <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-700 bg-emerald-50/50">Active</Badge>
                          ) : lastActive ? (
                            <Badge variant="secondary" className="text-[10px]">Logged In</Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px] text-stone-400 bg-stone-100 dark:bg-stone-800">Never Logged In</Badge>
                          )}
                          {lastActive ? (
                            <div className="text-[10px] text-muted-foreground mt-0.5" title={`Last active: ${new Date(lastActive).toLocaleString()}`}>
                              {minutesSinceActive !== null && minutesSinceActive < 60
                                ? `${minutesSinceActive}m ago`
                                : minutesSinceActive !== null && minutesSinceActive < 60 * 24
                                ? `${Math.floor(minutesSinceActive / 60)}h ago`
                                : formatDistanceToNow(lastActive, { addSuffix: true })}
                            </div>
                          ) : (
                            <div className="text-[10px] text-stone-400 mt-0.5">
                              Pending first login
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {user.hasPush ? (
                            <Bell className="h-4 w-4 text-green-500" />
                          ) : (
                            <BellOff className="h-4 w-4 text-muted-foreground" />
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="text-xs space-y-1">
                            <div className="flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                              <Eye className="h-3 w-3" />
                              <span>{user.recipeViewCount || 0} viewed</span>
                            </div>
                            <div className="flex items-center gap-1 text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              <span>
                                {user.total_sessions || 1} {user.total_sessions === 1 ? 'session' : 'sessions'}
                                {user.total_active_minutes ? ` (${user.total_active_minutes}m)` : ''}
                              </span>
                            </div>
                            {Boolean(user.preparedCount && user.preparedCount > 0) && (
                              <div className="flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                <ChefHat className="h-3 w-3" />
                                <span>{user.preparedCount} cooked</span>
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDistanceToNow(new Date(user.created_at), { addSuffix: true })}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm" onClick={(e) => e.stopPropagation()} disabled={actionLoading}>
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                              <DropdownMenuItem onClick={() => openUserDetail(user)}>
                                <Eye className="h-4 w-4 mr-2" /> View Details
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleToggleVerified(user)}>
                                <CheckCircle2 className="h-4 w-4 mr-2 text-emerald-600" />
                                {user.is_verified ? "Remove Mother Verification" : "Verify as Official Mother"}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              {user.is_banned ? (
                                <DropdownMenuItem onClick={() => handleUnban(user.id)}><UserX className="h-4 w-4 mr-2" /> Unban</DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem onClick={() => { setSelectedUser(user); setBanDialogOpen(true); }} className="text-amber-600">
                                  <Ban className="h-4 w-4 mr-2" /> Ban
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              {user.isAdmin ? (
                                <DropdownMenuItem onClick={() => handleDemote(user.id)}><ShieldOff className="h-4 w-4 mr-2" /> Remove Admin</DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem onClick={() => handlePromote(user.id)}><Shield className="h-4 w-4 mr-2" /> Promote Admin</DropdownMenuItem>
                              )}
                              {user.hasPush && (
                                <DropdownMenuItem onClick={() => { setSelectedUser(user); setNotifyDialogOpen(true); }}>
                                  <Send className="h-4 w-4 mr-2" /> Send Notification
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => { setSelectedUser(user); setDeleteDialogOpen(true); }} className="text-red-600">
                                <Trash2 className="h-4 w-4 mr-2" /> Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground">Page {currentPage} of {totalPages}</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* User Detail Dialog */}
      <Dialog open={detailDialogOpen} onOpenChange={setDetailDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedUser?.full_name}
              {selectedUser?.is_verified && <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 text-xs border-emerald-500/20"><CheckCircle2 className="h-3 w-3 mr-1" />Verified Mother</Badge>}
              {selectedUser?.isAdmin && <Badge variant="outline" className="bg-purple-500/10 text-purple-600 text-xs"><Shield className="h-3 w-3 mr-1" />Admin</Badge>}
            </DialogTitle>
            <DialogDescription>User profile and activity details</DialogDescription>
          </DialogHeader>
          
          {selectedUser && (
            <div className="space-y-4">
              {/* Profile Info */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Mother</p>
                  <p className="text-sm font-medium">{selectedUser.mother_name || '—'}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Baby</p>
                  <p className="text-sm font-medium flex items-center gap-1">
                    <Baby className="h-3.5 w-3.5" />
                    {selectedUser.baby_name || '—'}
                    {selectedUser.baby_birth_date && ` (${getBabyAge(selectedUser.baby_birth_date)}m)`}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Timezone</p>
                  <p className="text-sm font-medium flex items-center gap-1"><Globe className="h-3.5 w-3.5" />{selectedUser.timezone || 'UTC'}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Device</p>
                  <p className="text-sm font-medium">{selectedUser.device_info || '—'}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Sessions</p>
                  <p className="text-sm font-medium">{selectedUser.total_sessions || 0}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Push</p>
                  <p className="text-sm font-medium">{selectedUser.hasPush ? '✅ Active' : '❌ Not active'}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Registered</p>
                  <p className="text-sm font-medium">{formatDistanceToNow(new Date(selectedUser.created_at), { addSuffix: true })}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Last Active</p>
                  <p className="text-sm font-medium">{selectedUser.last_active ? formatDistanceToNow(new Date(selectedUser.last_active), { addSuffix: true }) : '—'}</p>
                </div>
                {selectedUser.dietary_preferences && selectedUser.dietary_preferences.length > 0 && (
                  <div className="col-span-2 space-y-1">
                    <p className="text-xs text-muted-foreground">Dietary Preferences</p>
                    <div className="flex flex-wrap gap-1">
                      {selectedUser.dietary_preferences.map(p => (
                        <Badge key={p} variant="secondary" className="text-[10px]">{p}</Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Cooked & Prepared Meals */}
              <div>
                <h4 className="text-sm font-semibold mb-2 flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                  <ChefHat className="h-4 w-4" /> Cooked &amp; Prepared Meals ({userCookedMeals.length})
                </h4>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {userCookedMeals.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No meals prepared yet</p>
                  ) : (
                    userCookedMeals.map((m, i) => (
                      <div key={i} className="flex items-center justify-between text-xs py-1.5 px-2 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/50 dark:border-amber-900/30">
                        <div className="flex items-center gap-2 truncate">
                          <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {getRecipeTitle(m.recipe_id)}
                          </span>
                          {m.meal_type && (
                            <Badge variant="outline" className="text-[9px] uppercase px-1.5 py-0">
                              {m.meal_type}
                            </Badge>
                          )}
                        </div>
                        <span className="text-muted-foreground shrink-0 text-[10px]">
                          {m.updated_at ? formatDistanceToNow(new Date(m.updated_at), { addSuffix: true }) : 'Prepared'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Recipe Views */}
              <div>
                <h4 className="text-sm font-semibold mb-2 flex items-center gap-1"><Eye className="h-4 w-4" /> Recipe Views ({userRecipeViews.length})</h4>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {userRecipeViews.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No recipe views</p>
                  ) : (
                    userRecipeViews.slice(0, 30).map((v, i) => (
                      <div key={i} className="flex items-center justify-between text-xs py-1 border-b border-border/30 last:border-0">
                        <span className="truncate font-medium text-stone-900 dark:text-stone-100">{getRecipeTitle(v.recipe_id)}</span>
                        <span className="text-muted-foreground shrink-0 text-[10px]">{v.viewed_at ? formatDistanceToNow(new Date(v.viewed_at), { addSuffix: true }) : ''}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Bookmarked Favorites */}
              <div>
                <h4 className="text-sm font-semibold mb-2 flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                  <Heart className="h-4 w-4" /> Bookmarked Favorites ({userFavorites.length})
                </h4>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {userFavorites.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No favorites saved</p>
                  ) : (
                    userFavorites.map((f, i) => (
                      <div key={i} className="flex items-center justify-between text-xs py-1 border-b border-border/30 last:border-0">
                        <span className="truncate font-medium text-stone-900 dark:text-stone-100">
                          {getRecipeTitle(f.recipe_id)}
                        </span>
                        <span className="text-muted-foreground shrink-0 text-[10px]">
                          {f.created_at ? formatDistanceToNow(new Date(f.created_at), { addSuffix: true }) : ''}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Activity Log */}
              <div>
                <h4 className="text-sm font-semibold mb-2 flex items-center gap-1"><Clock className="h-4 w-4" /> Recent Activity &amp; Movements ({userActivity.length})</h4>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {userActivity.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No activity logged</p>
                  ) : (
                    userActivity.map((a) => {
                      let displayAction = a.action_type;
                      let detailText = '';
                      if (a.action_type === 'view_recipe') {
                        displayAction = 'Viewed Recipe';
                        detailText = a.action_details?.title || getRecipeTitle(a.action_details?.recipe_id);
                      } else if (a.action_type === 'page_view') {
                        displayAction = 'Visited Page';
                        detailText = a.action_details?.path || '';
                      } else if (a.action_type === 'session_start') {
                        displayAction = 'Opened App';
                        detailText = a.action_details?.device || '';
                      } else if (typeof a.action_details === 'object') {
                        detailText = a.action_details?.title || a.action_details?.path || '';
                      }
                      return (
                        <div key={a.id} className="flex items-center justify-between text-xs py-1 border-b border-border/30 last:border-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <Badge variant="outline" className="text-[9px] shrink-0 font-semibold">{displayAction}</Badge>
                            <span className="truncate text-stone-700 dark:text-stone-300 font-medium">
                              {detailText}
                            </span>
                          </div>
                          <span className="text-muted-foreground shrink-0 text-[10px]">{a.created_at ? formatDistanceToNow(new Date(a.created_at), { addSuffix: true }) : ''}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Ban Dialog */}
      <AlertDialog open={banDialogOpen} onOpenChange={setBanDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Suspend / Ban User</AlertDialogTitle>
            <AlertDialogDescription>
              Block access for <strong>{selectedUser?.full_name}</strong>? They will be locked out of BabyBites access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-3 space-y-3">
            <div>
              <Label className="text-xs text-muted-foreground block mb-1.5">Quick Reason Select:</Label>
              <div className="flex flex-wrap gap-1.5">
                <Button 
                  type="button" 
                  size="sm" 
                  variant="outline" 
                  className="text-xs h-7 rounded-full" 
                  onClick={() => setBanReason('Free Trial Ended')}
                >
                  ⏳ Free Trial Ended
                </Button>
                <Button 
                  type="button" 
                  size="sm" 
                  variant="outline" 
                  className="text-xs h-7 rounded-full" 
                  onClick={() => setBanReason('Purchase Refunded')}
                >
                  💳 Purchase Refunded
                </Button>
                <Button 
                  type="button" 
                  size="sm" 
                  variant="outline" 
                  className="text-xs h-7 rounded-full" 
                  onClick={() => setBanReason('Account Suspended by Admin')}
                >
                  🚫 General Suspension
                </Button>
              </div>
            </div>
            <div>
              <Label htmlFor="banReason" className="text-xs">Reason details</Label>
              <Textarea 
                id="banReason" 
                placeholder="Reason (e.g. Free Trial Ended, Purchase refunded)..." 
                value={banReason} 
                onChange={(e) => setBanReason(e.target.value)} 
                className="mt-1.5 text-sm" 
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBan} disabled={actionLoading} className="bg-amber-600 hover:bg-amber-700 text-white">
              {actionLoading ? 'Suspending...' : 'Suspend Access'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Add Mother (VIP Gift Access) Dialog */}
      <Dialog open={addMotherDialogOpen} onOpenChange={setAddMotherDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2 text-[#1E5E3A] mb-1">
              <Gift className="h-5 w-5" />
              <DialogTitle>Add Mother &bull; VIP Gift Access</DialogTitle>
            </div>
            <DialogDescription>
              Create an account for a mother and grant her complimentary VIP access. The system will automatically create her credentials and email her the access details.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddMother} className="space-y-4 py-2">
            <div>
              <Label htmlFor="newEmail" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Mother's Email Address <span className="text-red-500">*</span>
              </Label>
              <div className="relative mt-1">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  id="newEmail" 
                  type="email" 
                  required
                  placeholder="mother@example.com" 
                  value={newMotherEmail} 
                  onChange={(e) => setNewMotherEmail(e.target.value)} 
                  className="pl-9"
                />
              </div>
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800/40 text-xs text-amber-900 dark:text-amber-200">
              <span className="font-semibold block mb-0.5">👶 Automated First-Login Onboarding:</span>
              You only need to enter the mother's email. On her very first login, she will fill in her name, baby's name, and real birthdate, saving them permanently.
            </div>

            <div>
              <Label htmlFor="trialDuration" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Free Access Duration
              </Label>
              <Select value={newMotherTrialDays} onValueChange={setNewMotherTrialDays}>
                <SelectTrigger id="trialDuration" className="mt-1">
                  <SelectValue placeholder="Select duration" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="3">3 Days (Quick Taste)</SelectItem>
                  <SelectItem value="5">5 Days</SelectItem>
                  <SelectItem value="7">7 Days (1 Week VIP Trial - Recommended)</SelectItem>
                  <SelectItem value="14">14 Days (2 Weeks)</SelectItem>
                  <SelectItem value="30">30 Days (Full Month Gift)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="newPassword" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Custom Password (Optional)
              </Label>
              <div className="relative mt-1">
                <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  id="newPassword" 
                  placeholder="Auto-generated secure password if empty" 
                  value={newMotherPassword} 
                  onChange={(e) => setNewMotherPassword(e.target.value)} 
                  className="pl-9"
                />
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Leave blank to automatically generate a friendly temporary password (e.g. Baby#9k4M2).
              </p>
            </div>

            <div>
              <Label htmlFor="customMessage" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Custom Personal Note (Optional)
              </Label>
              <textarea
                id="customMessage"
                rows={2}
                placeholder="Optional personalized greeting (e.g. Welcome to BabyBites, so thrilled to have you here!). Leave blank for default invitation text."
                value={newMotherCustomMessage}
                onChange={(e) => setNewMotherCustomMessage(e.target.value)}
                className="w-full mt-1 rounded-md border border-input bg-background px-3 py-2 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/40 text-xs text-emerald-800 dark:text-emerald-300">
              <span className="font-semibold block mb-0.5">✨ Automated Welcome Email:</span>
              She will immediately receive an official BabyBites invitation email in English with her login credentials and direct access button.
            </div>

            <DialogFooter className="pt-2">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setAddMotherDialogOpen(false)} 
                disabled={addMotherLoading}
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={addMotherLoading || !newMotherEmail}
                className="bg-[#1E5E3A] hover:bg-[#16482c] text-white gap-2"
              >
                {addMotherLoading ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Creating &amp; Sending Access...
                  </>
                ) : (
                  <>
                    <Gift className="h-4 w-4" />
                    Grant VIP Free Access
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User</AlertDialogTitle>
            <AlertDialogDescription>Permanently delete <strong>{selectedUser?.full_name}</strong>? Cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={actionLoading} className="bg-red-500 hover:bg-red-600">
              {actionLoading ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Notify Dialog */}
      <Dialog open={notifyDialogOpen} onOpenChange={setNotifyDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send Direct Message</DialogTitle>
            <DialogDescription>
              Deliver message to <strong>{selectedUser?.mother_name || selectedUser?.full_name}</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2 font-sans">
            <div>
              <Label className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300">
                Delivery Channel
              </Label>
              <div className="grid grid-cols-3 gap-2 mt-1.5">
                <button
                  type="button"
                  onClick={() => setNotifyChannel('both')}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                    notifyChannel === 'both'
                      ? 'border-[#1E5E3A] bg-[#EAF5EE] text-[#1E5E3A] dark:bg-emerald-950 dark:text-emerald-300'
                      : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  Push + Email
                </button>
                <button
                  type="button"
                  onClick={() => setNotifyChannel('email')}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                    notifyChannel === 'email'
                      ? 'border-[#1E5E3A] bg-[#EAF5EE] text-[#1E5E3A] dark:bg-emerald-950 dark:text-emerald-300'
                      : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  Email Only
                </button>
                <button
                  type="button"
                  onClick={() => setNotifyChannel('push')}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                    notifyChannel === 'push'
                      ? 'border-[#1E5E3A] bg-[#EAF5EE] text-[#1E5E3A] dark:bg-emerald-950 dark:text-emerald-300'
                      : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  Push Only
                </button>
              </div>
            </div>

            <div>
              <Label htmlFor="notifyTitle" className="text-xs font-semibold">Title *</Label>
              <Input 
                id="notifyTitle" 
                placeholder="e.g. 🥑 Important update on your baby's meal plan" 
                value={notifyTitle} 
                onChange={(e) => setNotifyTitle(e.target.value)} 
                className="mt-1 text-xs" 
              />
            </div>
            <div>
              <Label htmlFor="notifyBody" className="text-xs font-semibold">Message Body *</Label>
              <Textarea 
                id="notifyBody" 
                placeholder="Type your message here..." 
                value={notifyBody} 
                onChange={(e) => setNotifyBody(e.target.value)} 
                rows={4}
                className="mt-1 text-xs" 
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNotifyDialogOpen(false)} disabled={actionLoading}>Cancel</Button>
            <Button onClick={handleSendNotification} disabled={actionLoading || !notifyTitle || !notifyBody} className="bg-[#1E5E3A] hover:bg-[#16482c] text-white">
              {actionLoading ? 'Dispatching...' : 'Dispatch Notification'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BatchImportMothersModal 
        open={batchImportOpen} 
        onOpenChange={setBatchImportOpen} 
        onFinished={fetchUsers} 
      />
    </>
  );
};

export default UserManagement;
