import { useAdminRole } from '@/hooks/useAdminRole';
import { Navigate, useNavigate, Link } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import AdminDashboard from '@/components/admin/AdminDashboard';
import UserManagement from '@/components/admin/UserManagement';
import NotificationComposer from '@/components/admin/NotificationComposer';
import ActivityLogs from '@/components/admin/ActivityLogs';
import ContentModeration from '@/components/admin/ContentModeration';
import SystemHealth from '@/components/admin/SystemHealth';
import VideoRecipeManager from '@/components/admin/VideoRecipeManager';
import FinancialManagement from '@/components/admin/FinancialManagement';
import { RecipeManagement } from '@/components/admin/RecipeManagement';
import AdminRecipeImages from '@/pages/AdminRecipeImages';
import { 
  Shield, Users, Bell, Activity, MessageSquare, Server, 
  Film, ExternalLink, DollarSign, UtensilsCrossed, Image as ImageIcon, 
  Palette, Cloud, ArrowLeft, Sparkles, Rocket, RotateCcw
} from 'lucide-react';
import { ThemeManagement } from '@/components/admin/ThemeManagement';
import CloudQuotaMonitor from '@/components/admin/CloudQuotaMonitor';
import { useFeatureRelease } from '@/hooks/useFeatureRelease';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const PREVIEW_URL = 'https://app.babybites.space';

const Admin = () => {
  const { isAdmin, isLoading } = useAdminRole();
  const { isPublishedToAll, isUpdating, publishToAll, revertToAdminOnly, publishedAt } = useFeatureRelease();
  const { isSubscribed, subscribe } = usePushNotifications();
  const navigate = useNavigate();

  const handleTestAdminPush = async () => {
    try {
      if (!isSubscribed) {
        const ok = await subscribe();
        if (!ok) {
          toast.error('Ative a permissão de notificações do navegador primeiro.');
          return;
        }
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase.functions.invoke('send-direct-push', {
        body: {
          user_id: user.id,
          title: '🔔 Teste Admin BabyBites',
          body: 'Push Notification verificada na conta do Admin!',
        },
      });
      if (error) throw error;
      toast.success('Push de teste enviado!');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao testar push.');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] dark:bg-[#0f1411] container mx-auto p-4 space-y-4">
        <Skeleton className="h-12 w-48" />
        <Skeleton className="h-96 w-full rounded-3xl" />
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-[#FAF9F5] dark:bg-[#0f1411] text-stone-900 dark:text-stone-100 pb-16 w-full max-w-full overflow-x-hidden min-w-0 transition-colors">
      {/* Executive Admin Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#151a17]/95 backdrop-blur-md border-b border-stone-200/80 dark:border-stone-800 shadow-xs px-3 sm:px-6 py-3 transition-colors">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/')}
              className="h-9 px-2.5 rounded-full text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 font-semibold text-xs transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to App</span>
            </Button>

            <div className="h-4 w-[1px] bg-stone-300 dark:bg-stone-700 hidden sm:block" />

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#E8F3ED] text-[#1E5E3A] flex items-center justify-center shadow-xs border border-emerald-600/20">
                <Shield className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-bold text-stone-900 dark:text-white leading-tight flex items-center gap-1.5">
                  Admin Console
                  <span className="text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-950/80 text-[#1E5E3A] dark:text-emerald-300 px-2 py-0.5 rounded-full hidden sm:inline-block">
                    Super Admin
                  </span>
                </h1>
                <p className="text-[10px] text-stone-500 hidden sm:block">
                  BabyBites Operations & User Intelligence
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(PREVIEW_URL, '_blank', 'noopener,noreferrer')}
              className="h-8 px-2.5 text-xs rounded-full border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 text-stone-700 dark:text-stone-200 hover:bg-stone-100 transition-all font-semibold shadow-xs flex items-center gap-1.5"
            >
              <ExternalLink className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Open App Preview</span>
              <span className="sm:hidden">App</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Admin Body */}
      <main className="max-w-7xl mx-auto p-3 sm:p-6 space-y-6">
        {/* Staging & Release Control Card */}
        <div className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isPublishedToAll
            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
            : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
        }`}>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#1E5E3A] dark:text-emerald-400" />
              <h2 className="text-sm font-bold text-stone-900 dark:text-white">
                {isPublishedToAll
                  ? 'Atualização v2 Publicada para Todos os Usuários'
                  : 'Área de Teste do Admin (Usuários comuns NÃO veem ainda)'}
              </h2>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-300">
              {isPublishedToAll
                ? `Liberado globalmente${publishedAt ? ` em ${new Date(publishedAt).toLocaleString()}` : ''}. Você pode reverter a qualquer momento.`
                : 'Teste a Home por idade, Menu simplificado, Push Notifications e Comentários com @menções na sua conta antes de liberar para todos.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={handleTestAdminPush}
              className="rounded-xl text-xs font-semibold"
            >
              <Bell className="w-3.5 h-3.5 mr-1.5" />
              Testar Meu Push
            </Button>
            {isPublishedToAll ? (
              <Button
                variant="outline"
                size="sm"
                disabled={isUpdating}
                onClick={async () => {
                  const ok = await revertToAdminOnly();
                  if (ok) toast.success('Revertido: apenas o Admin vê a versão de teste agora.');
                }}
                className="rounded-xl text-xs font-semibold border-amber-300 text-amber-800 hover:bg-amber-100"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                Voltar p/ Só Admin
              </Button>
            ) : (
              <Button
                size="sm"
                disabled={isUpdating}
                onClick={async () => {
                  const ok = await publishToAll();
                  if (ok) toast.success('Deploy liberado para TODOS os usuários!');
                }}
                className="rounded-xl text-xs font-bold bg-[#1E5E3A] hover:bg-[#164a2d] text-white"
              >
                <Rocket className="w-3.5 h-3.5 mr-1.5" />
                {isUpdating ? 'Publicando...' : 'Publicar p/ Todos 🚀'}
              </Button>
            )}
          </div>
        </div>

        <Tabs defaultValue="users" className="w-full space-y-4">
          {/* Horizontal Smooth Scrollable Tabs Pill Bar */}
          <div className="w-full overflow-x-auto no-scrollbar pb-1">
            <TabsList className="inline-flex w-auto min-w-full p-1.5 bg-white dark:bg-stone-900/90 rounded-2xl border border-stone-200/80 dark:border-stone-800 gap-1.5 shadow-xs">
              <TabsTrigger 
                value="users" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <Users className="h-4 w-4" />
                <span>Users</span>
              </TabsTrigger>

              <TabsTrigger 
                value="dashboard" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <Activity className="h-4 w-4" />
                <span>Dashboard</span>
              </TabsTrigger>

              <TabsTrigger 
                value="financial" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <DollarSign className="h-4 w-4" />
                <span>Finance</span>
              </TabsTrigger>

              <TabsTrigger 
                value="recipes" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <UtensilsCrossed className="h-4 w-4" />
                <span>Recipes</span>
              </TabsTrigger>

              <TabsTrigger 
                value="images" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <ImageIcon className="h-4 w-4" />
                <span>Images</span>
              </TabsTrigger>

              <TabsTrigger 
                value="theme" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <Palette className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Theme</span>
              </TabsTrigger>

              <TabsTrigger 
                value="notifications" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <Bell className="h-4 w-4" />
                <span>Notifications</span>
              </TabsTrigger>

              <TabsTrigger 
                value="quotas" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <Cloud className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Cloud Quotas</span>
              </TabsTrigger>

              <TabsTrigger 
                value="videos" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <Film className="h-4 w-4" />
                <span>Videos</span>
              </TabsTrigger>

              <TabsTrigger 
                value="health" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <Server className="h-4 w-4" />
                <span>System</span>
              </TabsTrigger>

              <TabsTrigger 
                value="content" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <MessageSquare className="h-4 w-4" />
                <span>Community</span>
              </TabsTrigger>

              <TabsTrigger 
                value="logs" 
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs text-stone-600 dark:text-stone-300"
              >
                <Activity className="h-4 w-4" />
                <span>Logs</span>
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="users" className="mt-4"><UserManagement /></TabsContent>
          <TabsContent value="dashboard" className="mt-4"><AdminDashboard /></TabsContent>
          <TabsContent value="financial" className="mt-4"><FinancialManagement /></TabsContent>
          <TabsContent value="recipes" className="mt-4"><RecipeManagement /></TabsContent>
          <TabsContent value="images" className="mt-4"><AdminRecipeImages /></TabsContent>
          <TabsContent value="theme" className="mt-4"><ThemeManagement /></TabsContent>
          <TabsContent value="notifications" className="mt-4"><NotificationComposer /></TabsContent>
          <TabsContent value="quotas" className="mt-4"><CloudQuotaMonitor /></TabsContent>
          <TabsContent value="videos" className="mt-4"><VideoRecipeManager /></TabsContent>
          <TabsContent value="health" className="mt-4"><SystemHealth /></TabsContent>
          <TabsContent value="content" className="mt-4"><ContentModeration /></TabsContent>
          <TabsContent value="logs" className="mt-4"><ActivityLogs /></TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Admin;
