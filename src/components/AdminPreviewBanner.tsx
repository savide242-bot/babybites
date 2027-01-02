import React, { useState } from "react";
import { useFeatureRelease } from "@/hooks/useFeatureRelease";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { supabase } from "@/integrations/supabase/client";
import { Rocket, Bell, Eye, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

export const AdminPreviewBanner: React.FC = () => {
  const {
    isAdmin,
    isPublishedToAll,
    simulateUserView,
    isUpdating,
    publishToAll,
    toggleSimulateUserView,
  } = useFeatureRelease();
  const { isSubscribed, subscribe } = usePushNotifications();
  const [testingPush, setTestingPush] = useState(false);

  // Regular users NEVER see this banner
  if (!isAdmin) return null;

  const handleQuickTestPush = async () => {
    setTestingPush(true);
    try {
      if (!isSubscribed) {
        const ok = await subscribe();
        if (!ok) {
          toast.error("Ative a permissão de notificações do navegador primeiro.");
          return;
        }
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase.functions.invoke("send-direct-push", {
        body: {
          user_id: user.id,
          title: "🔔 Teste Admin BabyBites",
          body: "Notificação Push recebida com sucesso na sua conta de Admin!",
        },
      });
      if (error) throw error;
      toast.success("Push enviado para o seu dispositivo!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao enviar push de teste.");
    } finally {
      setTestingPush(false);
    }
  };

  const handlePublish = async () => {
    const ok = await publishToAll();
    if (ok) {
      toast.success("Atualização liberada para TODOS os usuários com sucesso!");
    } else {
      toast.error("Não foi possível liberar a atualização.");
    }
  };

  return (
    <div className="bg-[#143D26] text-white text-[11px] px-3 py-1.5 border-b border-emerald-700/60 flex flex-wrap items-center justify-between gap-2 z-50">
      <div className="flex items-center gap-2 min-w-0">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
        <span className="font-semibold truncate">
          {isPublishedToAll
            ? "Modo Produção: Nova versão ativa para todos os usuários"
            : simulateUserView
            ? "Pré-visualizando como usuário comum (versão antiga)"
            : "Modo Teste Admin: Só você vê as novas atualizações"}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleQuickTestPush}
          disabled={testingPush}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold transition-colors"
        >
          <Bell className="w-3 h-3" />
          <span>{testingPush ? "Enviando..." : "Testar Push"}</span>
        </button>

        {!isPublishedToAll && (
          <button
            type="button"
            onClick={() => toggleSimulateUserView(!simulateUserView)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold transition-colors"
          >
            <Eye className="w-3 h-3" />
            <span>{simulateUserView ? "Ver Novo (Admin)" : "Ver Antigo"}</span>
          </button>
        )}

        <Link
          to="/admin"
          className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold transition-colors"
        >
          Admin
        </Link>

        {!isPublishedToAll && (
          <button
            type="button"
            onClick={handlePublish}
            disabled={isUpdating}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#48B774] hover:bg-[#3aa564] text-white font-bold transition-colors"
          >
            <Rocket className="w-3 h-3" />
            <span>{isUpdating ? "Publicando..." : "Publicar p/ Todos"}</span>
          </button>
        )}
      </div>
    </div>
  );
};
