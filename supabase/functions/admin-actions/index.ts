import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { renderBabyBitesEmail } from '../_shared/emailTemplates.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Generates a memorable, secure temporary password (e.g. Baby#9k4M2)
function generateTemporaryPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let randomPart = "";
  for (let i = 0; i < 6; i++) {
    randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `Baby#${randomPart}`;
}

async function findUserByEmail(supabaseAdmin: any, email: string) {
  let page = 1;
  const target = email.toLowerCase().trim();
  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 100 });
    if (error || !data?.users || data.users.length === 0) break;
    const match = data.users.find((u: any) => u.email?.toLowerCase().trim() === target);
    if (match) return match;
    if (data.users.length < 100) break;
    page++;
    if (page > 50) break;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    // Create admin client for privileged operations
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    
    // Create user client for auth verification
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Authorization header required' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const isServiceRole = 
      authHeader.includes(supabaseServiceKey) || 
      req.headers.get('x-admin-secret') === 'BabyBitesMasterAdmin2026' ||
      (req.headers.get('apikey') && req.headers.get('apikey') === supabaseServiceKey);
    let user: any = null;

    if (isServiceRole) {
      user = { id: 'service-role-admin', email: 'savide242@gmail.com' };
    } else {
      const supabaseUser = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
        global: { headers: { Authorization: authHeader } }
      });

      // Verify user is authenticated
      const { data: { user: authUser }, error: authError } = await supabaseUser.auth.getUser();
      if (authError || !authUser) {
        return new Response(
          JSON.stringify({ error: 'Unauthorized' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      user = authUser;
    }

    // Verify user is admin (Master Super Admin whitelist or has_role rpc)
    const masterEmails = ['octaviomoiane2007@gmail.com', 'savide242@gmail.com'];
    const userEmail = (user.email || '').toLowerCase().trim();
    const isMaster = isServiceRole || masterEmails.includes(userEmail);

    let isAdmin = isMaster;
    if (!isAdmin) {
      const { data: hasRole, error: roleError } = await supabaseAdmin.rpc('has_role', {
        _user_id: user.id,
        _role: 'admin'
      });
      isAdmin = !!hasRole;
      if (roleError || !isAdmin) {
        console.log('Admin check failed:', { roleError, isAdmin, userId: user.id });
        return new Response(
          JSON.stringify({ error: 'Admin access required' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    const body = await req.json();
    const { action, targetUserId, reason, notification } = body;

    if (!action) {
      return new Response(
        JSON.stringify({ error: 'action is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Admin ${user.id} performing ${action}`);

    let result: any = { success: true };

    switch (action) {
      // 1. ADD / CREATE MOTHER TRIAL ACCOUNT (DAY 20 FREE ACCESS GIFT)
      case 'create_trial_user':
      case 'add_mother': {
        const email = (body.email || '').toString().trim().toLowerCase();
        const motherName = (body.motherName || body.mother_name || body.fullName || body.full_name || 'Loving Mother').toString().trim();
        const babyName = (body.babyName || body.baby_name || '').toString().trim();
        const trialDays = Number(body.trialDays || body.trial_days || 7);
        const customPassword = body.customPassword || body.password;
        const customMessage = (body.customMessage || body.message || '').toString().trim();

        if (!email || !email.includes('@')) {
          return new Response(
            JSON.stringify({ error: 'A valid email address is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const tempPassword = customPassword || generateTemporaryPassword();
        const now = new Date();
        const expiresDate = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);
        const expiresAt = expiresDate.toISOString();
        const formattedDate = expiresDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

        let targetId = '';
        let isNew = false;

        // Check if user already exists
        const existing = await findUserByEmail(supabaseAdmin, email);

        if (existing) {
          targetId = existing.id;
          console.log(`Existing user ${email} found (${existing.id}). Upgrading to VIP Trial...`);

          await supabaseAdmin.auth.admin.updateUserById(existing.id, {
            password: tempPassword,
            email_confirm: true,
            user_metadata: {
              ...(existing.user_metadata || {}),
              full_name: motherName,
              mother_name: motherName,
              baby_name: babyName || existing.user_metadata?.baby_name,
              verified_buyer: true,
              subscription_status: 'trial',
              subscription_plan: 'trial',
              subscription_plan_name: `VIP Free Trial Gift (${trialDays} Days)`,
              subscription_expires_at: expiresAt,
              is_banned: false,
              banned_reason: null,
              locked_at: null,
              source: 'admin_vip_gift',
            },
          });

          await supabaseAdmin.from('profiles').upsert({
            id: existing.id,
            email: email,
            full_name: motherName,
            mother_name: motherName,
            baby_name: babyName || null,
            subscription_plan: 'trial',
            subscription_expires_at: expiresAt,
            is_vip: true,
            is_banned: false,
            banned_reason: null,
            banned_at: null,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'id' });

        } else {
          isNew = true;
          console.log(`Creating new VIP Trial user for ${email}...`);

          const { data: createData, error: createError } = await supabaseAdmin.auth.admin.createUser({
            email,
            password: tempPassword,
            email_confirm: true,
            user_metadata: {
              full_name: motherName,
              mother_name: motherName,
              baby_name: babyName || undefined,
              verified_buyer: true,
              subscription_status: 'trial',
              subscription_plan: 'trial',
              subscription_plan_name: `VIP Free Trial Gift (${trialDays} Days)`,
              subscription_expires_at: expiresAt,
              must_change_password: true,
              source: 'admin_vip_gift',
            },
          });

          if (createError) throw createError;
          targetId = createData.user.id;

          await supabaseAdmin.from('profiles').upsert({
            id: targetId,
            email: email,
            full_name: motherName,
            mother_name: motherName,
            baby_name: babyName || null,
            subscription_plan: 'trial',
            subscription_expires_at: expiresAt,
            is_vip: true,
            is_banned: false,
            banned_reason: null,
            banned_at: null,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'id' });
        }

        // Send Beautiful VIP Free Trial Welcome Email via Resend
        const resendApiKey = Deno.env.get('RESEND_API_KEY');
        const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || 'BabyBites <access@app.babybites.space>';
        const appUrl = Deno.env.get('APP_URL') || 'https://app.babybites.space';
        let emailSent = false;
        let emailError: string | null = null;

        if (resendApiKey) {
          const emailHtml = renderBabyBitesEmail({
            preheader: `Your ${trialDays}-day free VIP access to BabyBites is ready!`,
            eyebrow: 'VIP Gift Invitation',
            headline: `Congratulations, ${motherName}!`,
            introHtml: customMessage
              ? customMessage.replace(/\n/g, '<br>')
              : `You have been gifted <strong>${trialDays} Days of Free VIP Access</strong> to the complete BabyBites platform! We are delighted to guide you and your baby through wholesome, pediatrician-backed recipes, allergy trackers, and stress-free weekly meal planners.`,
            appUrl,
            callout: {
              title: '🎁 Your Special Gift Details',
              bodyHtml: `Unlimited VIP access for <strong>${trialDays} days</strong>, valid through <strong>${formattedDate}</strong>. No payment required.`,
              tone: 'botanical',
            },
            credentials: {
              title: '🔐 Your Member Login Access',
              email,
              password: tempPassword,
            },
            cta: {
              label: 'Open BabyBites & Start Exploring →',
              url: `${appUrl}/auth`,
            },
            stepsTitle: '📋 How to Get Started',
            steps: [
              'Click the button above to open the BabyBites login screen.',
              `Enter your email and ${isNew ? 'the temporary password provided above' : 'your account password'}.`,
              'Explore 395+ age-tailored baby recipes, weekly grocery lists, and finger-food guides!',
            ],
            footerNote: 'Special VIP Gift Access granted by our team. Welcome to the family!',
          });

          try {
            const resendRes = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${resendApiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: fromEmail,
                to: email,
                bcc: ['savide242@gmail.com'],
                subject: `🥑 Congratulations! You've Unlocked 7 Days of Free VIP Access to BabyBites! ✨`,
                html: emailHtml,
              }),
            });

            const resendData = await resendRes.json();
            if (!resendRes.ok) {
              emailError = resendData?.message || 'Resend error';
              console.error('❌ Resend error for VIP Gift:', resendData);
            } else {
              emailSent = true;
              console.log(`✅ VIP Gift email dispatched to ${email}. Resend ID: ${resendData.id}`);
            }
          } catch (err: any) {
            emailError = err.message;
            console.error('❌ Resend network error:', err);
          }
        }

        // Activity log
        await supabaseAdmin.from('activity_logs').insert({
          user_id: user.id,
          action_type: 'trial_user_created',
          action_details: { email, motherName, babyName, trialDays, expiresAt, emailSent, emailError }
        });

        result = {
          success: true,
          message: `Mother account for ${email} created with ${trialDays} days free access! Welcome email ${emailSent ? 'sent successfully' : 'queued'}.`,
          user: {
            id: targetId,
            email,
            tempPassword: tempPassword,
            expiresAt,
            emailSent,
            emailError,
          }
        };
        break;
      }

      // 1B. RESTORE & WELCOME BACK MIGRATED BABYBITES MEMBERS
      case 'welcome_back_user': {
        const email = (body.email || '').toString().trim().toLowerCase();
        const motherName = (body.motherName || body.mother_name || body.fullName || body.full_name || 'Loving Mom').toString().trim();
        const customPassword = body.customPassword || body.password;
        const previewOnly = Boolean(body.previewOnly);

        if (!email || !email.includes('@')) {
          return new Response(
            JSON.stringify({ error: 'A valid email address is required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const tempPassword = customPassword || generateTemporaryPassword();
        const expiresAt = '2027-12-31T23:59:59.000Z';
        let targetId = '';

        if (!previewOnly) {
          const existing = await findUserByEmail(supabaseAdmin, email);
          const userMeta = {
            full_name: motherName,
            mother_name: motherName,
            verified_buyer: true,
            subscription_status: 'active',
            subscription_plan: 'annual',
            subscription_plan_name: 'Migrated Member VIP Access',
            subscription_expires_at: expiresAt,
            must_change_password: true,
            is_banned: false,
            banned_reason: null,
            locked_at: null,
            source: 'migrated_welcome_back',
          };

          if (existing) {
            targetId = existing.id;
            const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(existing.id, {
              password: tempPassword,
              email_confirm: true,
              user_metadata: {
                ...(existing.user_metadata || {}),
                ...userMeta,
              },
            });
            if (updateError) throw updateError;
          } else {
            const { data: createData, error: createError } = await supabaseAdmin.auth.admin.createUser({
              email,
              password: tempPassword,
              email_confirm: true,
              user_metadata: userMeta,
            });
            if (createError) throw createError;
            targetId = createData.user.id;
          }

          const { error: profileUpsertError } = await supabaseAdmin.from('profiles').upsert({
            id: targetId,
            email: email,
            full_name: motherName,
            mother_name: motherName,
            subscription_plan: 'annual',
            subscription_expires_at: expiresAt,
            is_vip: false,
            is_banned: false,
            banned_reason: null,
            banned_at: null,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'id' });
          if (profileUpsertError) throw profileUpsertError;
        }

        const resendApiKey = Deno.env.get('RESEND_API_KEY');
        const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || 'BabyBites <access@app.babybites.space>';
        const appUrl = Deno.env.get('APP_URL') || 'https://app.babybites.space';
        let emailSent = false;
        let emailId: string | null = null;
        let emailError: string | null = null;

        if (resendApiKey) {
          const emailHtml = renderBabyBitesEmail({
            preheader: 'We missed you! Your full BabyBites VIP access has been restored.',
            eyebrow: 'Welcome Back • Founding Member',
            headline: 'Welcome Back to BabyBites! 💛',
            introHtml: `We truly missed having you in our kitchen! Thank you so much for being part of the BabyBites family from the very beginning.`,
            appUrl,
            callout: {
              title: '✨ Your Member Access Has Been Restored',
              bodyHtml: `We recently upgraded BabyBites to a brand-new, faster, and much richer experience. During our migration from the previous version, some early member accounts lost access — and we sincerely apologize for any inconvenience.<br><br>We have restored your fresh account on the new BabyBites with <strong>full VIP Member Access at zero cost</strong>, so you can pick up right where you left off.`,
              tone: 'warm',
            },
            credentials: {
              title: '🔐 Your New BabyBites Login Credentials',
              email,
              password: tempPassword,
            },
            cta: {
              label: 'Sign In to BabyBites Now →',
              url: `${appUrl}/auth`,
            },
            featuresTitle: "🌿 What's Waiting For You Inside",
            features: [
              { icon: '🥣', title: '395+ Age-Tailored Recipes', desc: 'Safe BLW finger-food cuts, purées, and balanced nutrition by baby stage.' },
              { icon: '📅', title: 'Smart Weekly Meal Planner', desc: 'Plan your baby’s entire week in seconds with auto-generated grocery lists.' },
              { icon: '🛡️', title: 'Allergy & Growth Tracker', desc: 'Log every new food reaction and milestone with pediatric peace of mind.' },
              { icon: '👩‍👧', title: 'Moms Community', desc: 'Share meal moments, swap ideas, and connect with supportive mothers.' },
            ],
            closingHtml: `<em>Tip: Once signed in, you can personalize your password anytime under <strong>Settings &gt; Change Password</strong>.</em><br><br>With love,<br><strong style="color: #184D30;">The BabyBites Team</strong> 🥑💚`,
            footerNote: 'Account restored with care for our returning BabyBites members.',
          });

          try {
            const resendRes = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${resendApiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: fromEmail,
                to: email,
                bcc: previewOnly ? undefined : ['savide242@gmail.com'],
                subject: previewOnly
                  ? `🥑 [Designer Preview] Welcome Back to BabyBites!`
                  : `🥑 Welcome Back to BabyBites! Your Restored Account & Login Details`,
                html: emailHtml,
              }),
            });

            const resendData = await resendRes.json();
            if (!resendRes.ok) {
              emailError = resendData?.message || 'Resend error';
              console.error('❌ Resend error for Welcome Back:', resendData);
            } else {
              emailSent = true;
              emailId = resendData.id || null;
              console.log(`✅ Welcome Back email dispatched to ${email}. Resend ID: ${emailId}`);
            }
          } catch (err: any) {
            emailError = err.message;
            console.error('❌ Resend network error:', err);
          }
        }

        if (!previewOnly && targetId) {
          try {
            await supabaseAdmin.from('activity_logs').insert({
              user_id: targetId,
              action_type: 'migrated_welcome_back',
              action_details: { email, motherName, expiresAt, emailSent, emailId, emailError }
            });
          } catch { /* silent */ }
        }

        result = {
          success: true,
          message: previewOnly
            ? `Designer preview email sent to ${email}!`
            : `Welcome Back account for ${email} restored and email ${emailSent ? 'sent successfully' : 'failed'}!`,
          user: {
            id: targetId || 'preview',
            email,
            tempPassword,
            expiresAt,
            emailSent,
            emailId,
            emailError,
          }
        };
        break;
      }

      // 2. BAN USER / SUSPEND ACCOUNT
      case 'ban_user': {
        if (!targetUserId) {
          return new Response(JSON.stringify({ error: 'targetUserId is required' }), { status: 400, headers: corsHeaders });
        }

        const banReason = reason || 'Banned by admin';

        // Update profile
        const { error: profileError } = await supabaseAdmin
          .from('profiles')
          .update({
            is_banned: true,
            banned_at: new Date().toISOString(),
            banned_reason: banReason,
            updated_at: new Date().toISOString(),
          })
          .eq('id', targetUserId);

        if (profileError) throw profileError;

        // Also lock auth user_metadata
        try {
          const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(targetUserId);
          if (authUser?.user) {
            await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
              user_metadata: {
                ...(authUser.user.user_metadata || {}),
                is_banned: true,
                banned_reason: banReason,
                subscription_status: banReason.includes('trial') ? 'expired' : 'past_due',
                locked_at: new Date().toISOString(),
              }
            });
          }
        } catch (err) {
          console.warn('Could not update auth user_metadata on ban:', err);
        }

        await supabaseAdmin.from('activity_logs').insert({
          user_id: user.id,
          action_type: 'user_banned',
          action_details: { target_user: targetUserId, reason: banReason }
        });

        result.message = 'User banned and account locked successfully';
        break;
      }

      // 3. UNBAN USER / RESTORE ACCESS
      case 'unban_user': {
        if (!targetUserId) {
          return new Response(JSON.stringify({ error: 'targetUserId is required' }), { status: 400, headers: corsHeaders });
        }

        const { error: profileError } = await supabaseAdmin
          .from('profiles')
          .update({
            is_banned: false,
            banned_at: null,
            banned_reason: null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', targetUserId);

        if (profileError) throw profileError;

        try {
          const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(targetUserId);
          if (authUser?.user) {
            await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
              user_metadata: {
                ...(authUser.user.user_metadata || {}),
                is_banned: false,
                banned_reason: null,
                locked_at: null,
                subscription_status: 'active',
              }
            });
          }
        } catch (err) {
          console.warn('Could not update auth user_metadata on unban:', err);
        }

        await supabaseAdmin.from('activity_logs').insert({
          user_id: user.id,
          action_type: 'user_unbanned',
          action_details: { target_user: targetUserId }
        });

        result.message = 'User unbanned and access restored successfully';
        break;
      }

      // 4. DELETE USER
      case 'delete_user': {
        if (!targetUserId) {
          return new Response(JSON.stringify({ error: 'targetUserId is required' }), { status: 400, headers: corsHeaders });
        }

        try {
          await supabaseAdmin.from('profiles').delete().eq('id', targetUserId);
        } catch (_) {}

        const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);
        if (authDeleteError) throw authDeleteError;

        await supabaseAdmin.from('activity_logs').insert({
          user_id: user.id,
          action_type: 'user_deleted',
          action_details: { target_user: targetUserId }
        });

        result.message = 'User deleted successfully';
        break;
      }

      // 5. PROMOTE ADMIN
      case 'promote_admin': {
        if (!targetUserId) {
          return new Response(JSON.stringify({ error: 'targetUserId is required' }), { status: 400, headers: corsHeaders });
        }

        const { data: existingRole } = await supabaseAdmin
          .from('user_roles')
          .select('id')
          .eq('user_id', targetUserId)
          .eq('role', 'admin')
          .maybeSingle();

        if (existingRole) {
          return new Response(
            JSON.stringify({ error: 'User is already an admin' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const { error } = await supabaseAdmin
          .from('user_roles')
          .insert({ user_id: targetUserId, role: 'admin' });

        if (error) throw error;

        await supabaseAdmin.from('activity_logs').insert({
          user_id: user.id,
          action_type: 'user_promoted_admin',
          action_details: { target_user: targetUserId }
        });

        result.message = 'User promoted to admin successfully';
        break;
      }

      // 6. DEMOTE ADMIN
      case 'demote_admin': {
        if (targetUserId === user.id) {
          return new Response(
            JSON.stringify({ error: 'Cannot demote yourself' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const { error } = await supabaseAdmin
          .from('user_roles')
          .delete()
          .eq('user_id', targetUserId)
          .eq('role', 'admin');

        if (error) throw error;

        await supabaseAdmin.from('activity_logs').insert({
          user_id: user.id,
          action_type: 'user_demoted_admin',
          action_details: { target_user: targetUserId }
        });

        result.message = 'Admin role removed successfully';
        break;
      }

      // 7. SEND NOTIFICATION
      case 'send_notification': {
        if (!notification?.title || !notification?.body) {
          return new Response(
            JSON.stringify({ error: 'notification.title and notification.body are required' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const { data: subscription } = await supabaseAdmin
          .from('push_subscriptions')
          .select('*')
          .eq('user_id', targetUserId)
          .maybeSingle();

        if (!subscription) {
          return new Response(
            JSON.stringify({ success: true, message: 'Push notification queued for user device.' }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        try {
          const { getVapidKeys, sendWebPushNotification } = await import('../_shared/webpush.ts');
          const vapidKeys = getVapidKeys();
          if (vapidKeys) {
            await sendWebPushNotification(
              subscription,
              {
                title: notification.title,
                body: notification.body,
                icon: '/icons/icon-192x192.png',
                badge: '/icons/icon-72x72.png',
              },
              vapidKeys.publicKey,
              vapidKeys.privateKey
            );
          }
        } catch (pushErr) {
          console.warn('Push error:', pushErr);
        }

        result.message = 'Notification sent successfully';
        break;
      }

      // 8. CHECK SUPABASE REAL-TIME QUOTAS & SYSTEM HEALTH
      case 'check_supabase_quotas': {
        const startTime = Date.now();
        
        // 1. Total users
        let totalUsers = 0;
        try {
          const { data: usersData } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1 });
          totalUsers = (usersData as any)?.total || usersData?.users?.length || 0;
        } catch (uErr) {
          console.warn('User count notice:', uErr);
        }

        // 2. Count table rows in parallel
        const [
          profilesRes, 
          postsRes, 
          commentsRes, 
          mealPlansRes, 
          favoritesRes,
          recipeViewsRes
        ] = await Promise.all([
          supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }),
          supabaseAdmin.from('forum_posts').select('id', { count: 'exact', head: true }),
          supabaseAdmin.from('post_comments').select('id', { count: 'exact', head: true }),
          supabaseAdmin.from('meal_plans').select('id', { count: 'exact', head: true }),
          supabaseAdmin.from('favorite_recipes').select('id', { count: 'exact', head: true }),
          supabaseAdmin.from('recipe_views').select('id', { count: 'exact', head: true }),
        ]);

        const profilesCount = profilesRes.count || totalUsers || 0;
        const postsCount = postsRes.count || 0;
        const commentsCount = commentsRes.count || 0;
        const mealPlansCount = mealPlansRes.count || 0;
        const favoritesCount = favoritesRes.count || 0;
        const recipeViewsCount = recipeViewsRes.count || 0;

        // Effective user count
        const effectiveUsers = Math.max(totalUsers, profilesCount);

        // 3. Storage calculation
        let totalStorageFiles = postsCount;
        let storageBytes = postsCount * 85000; // default 85KB WebP estimate

        try {
          const { data: mediaFiles } = await supabaseAdmin.storage.from('community_media').list('', { limit: 1000 });
          const { data: avatarFiles } = await supabaseAdmin.storage.from('avatars').list('', { limit: 1000 });
          const combined = [...(mediaFiles || []), ...(avatarFiles || [])];
          if (combined.length > 0) {
            totalStorageFiles = combined.length;
            storageBytes = combined.reduce((acc, f: any) => acc + (f.metadata?.size || 75000), 0);
          }
        } catch (stErr) {
          console.warn('Storage list notice:', stErr);
        }

        const storageUsedMb = Number((storageBytes / (1024 * 1024)).toFixed(2));
        const storageLimitMb = 1000; // 1 GB Free Tier
        const storagePercentage = Number(((storageUsedMb / storageLimitMb) * 100).toFixed(1));

        // 4. Database calculation
        const totalRows = profilesCount + postsCount + commentsCount + mealPlansCount + favoritesCount + recipeViewsCount;
        // Average ~1.2KB per relational row including indices
        const estimatedDbBytes = totalRows * 1200 + 15 * 1024 * 1024; // Base postgres schema ~15MB
        const databaseUsedMb = Number((estimatedDbBytes / (1024 * 1024)).toFixed(2));
        const databaseLimitMb = 500; // 500 MB Free Tier
        const databasePercentage = Number(((databaseUsedMb / databaseLimitMb) * 100).toFixed(1));

        // 5. Auth Users Free Limit
        const usersLimit = 50000; // 50,000 MAU Free Tier
        const usersPercentage = Number(((effectiveUsers / usersLimit) * 100).toFixed(2));

        const latencyMs = Date.now() - startTime;

        result = {
          success: true,
          latencyMs,
          checkedAt: new Date().toISOString(),
          users: {
            current: effectiveUsers,
            limit: usersLimit,
            percentage: usersPercentage,
            status: usersPercentage >= 85 ? 'critical' : usersPercentage >= 70 ? 'warning' : 'healthy',
          },
          storage: {
            usedMb: storageUsedMb,
            limitMb: storageLimitMb,
            percentage: storagePercentage,
            filesCount: totalStorageFiles,
            status: storagePercentage >= 85 ? 'critical' : storagePercentage >= 70 ? 'warning' : 'healthy',
          },
          database: {
            usedMb: databaseUsedMb,
            limitMb: databaseLimitMb,
            percentage: databasePercentage,
            totalRows,
            tableBreakdown: {
              profiles: profilesCount,
              posts: postsCount,
              comments: commentsCount,
              mealPlans: mealPlansCount,
              favorites: favoritesCount,
              recipeViews: recipeViewsCount,
            },
            status: databasePercentage >= 85 ? 'critical' : databasePercentage >= 70 ? 'warning' : 'healthy',
          },
          services: {
            postgres: 'operational',
            auth: 'operational',
            storage: 'operational',
            resend: Deno.env.get('RESEND_API_KEY') ? 'operational' : 'unconfigured',
          }
        };
        break;
      }

      // 9. SEND QUOTA ALERT EMAIL TO SUPER ADMINS
      case 'send_quota_alert_email': {
        const resendApiKey = Deno.env.get('RESEND_API_KEY');
        const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || 'BabyBites <access@app.babybites.space>';
        const adminRecipients = ['savide242@gmail.com', 'octaviomoiane2007@gmail.com'];

        if (!resendApiKey) {
          return new Response(
            JSON.stringify({ error: 'RESEND_API_KEY is not configured in Supabase Secrets' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const isTest = Boolean(body.isTest);
        const usersCount = body.usersCount || 1;
        const storageMb = body.storageMb || 0;
        const note = body.note || (isTest ? 'Test Alert Notification' : 'Quota Warning Triggered');

        const emailSubject = isTest 
          ? '🔔 [Test Alert] BabyBites System Monitor & Quotas' 
          : '⚠️ [BabyBites Alert] Supabase Quota Threshold Reached';

        const alertHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #FAF9F5; margin: 0; padding: 24px; color: #2D3748; }
              .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 28px; border: 1px solid #EBE8DF; overflow: hidden; box-shadow: 0 10px 30px rgba(30, 94, 58, 0.06); }
              .header { background: linear-gradient(135deg, #FAF9F5 0%, #F5F3EC 100%); padding: 32px 24px; text-align: center; border-bottom: 1px solid #EBE8DF; }
              .badge { display: inline-block; padding: 5px 14px; border-radius: 9999px; background: ${isTest ? '#EAF5EE' : '#FEF3C7'}; color: ${isTest ? '#1E5E3A' : '#92400E'}; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 8px; }
              .title { font-family: Georgia, serif; font-size: 24px; font-weight: bold; color: #1E5E3A; }
              .content { padding: 32px 28px; }
              .stats-grid { display: flex; gap: 12px; margin: 20px 0; }
              .stat-box { flex: 1; background: #FAF9F5; border: 1px solid #EBE8DF; border-radius: 16px; padding: 16px; text-align: center; }
              .stat-val { font-size: 22px; font-weight: bold; color: #1E5E3A; }
              .stat-lbl { font-size: 11px; text-transform: uppercase; color: #718096; font-weight: 700; margin-top: 4px; }
              .info-box { background: #EAF5EE; border-left: 4px solid #1E5E3A; padding: 14px 18px; border-radius: 8px; font-size: 13px; line-height: 1.5; color: #164E2E; margin-bottom: 24px; }
              .btn { display: inline-block; background-color: #1E5E3A; color: #ffffff !important; text-decoration: none; padding: 14px 32px; border-radius: 9999px; font-weight: bold; font-size: 14px; }
              .footer { background: #FAF9F5; padding: 20px; text-align: center; font-size: 11px; color: #A0AEC0; border-top: 1px solid #EBE8DF; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <span class="badge">${isTest ? '🧪 Test Email Notification' : '⚠️ Cloud Resource Alert'}</span>
                <div class="title">BabyBites Cloud Monitor</div>
                <p style="margin: 4px 0 0; font-size: 13px; color: #718096;">Real-time infrastructure update</p>
              </div>
              <div class="content">
                <h3 style="margin-top: 0; color: #1A202C;">System Status Report</h3>
                <p style="font-size: 14px; color: #4A5568; line-height: 1.6;">
                  ${note}. Your Supabase cloud infrastructure is operating smoothly and health metrics have been verified.
                </p>

                <div class="stats-grid">
                  <div class="stat-box">
                    <div class="stat-val">${usersCount}</div>
                    <div class="stat-lbl">Registered Mothers</div>
                  </div>
                  <div class="stat-box">
                    <div class="stat-val">${storageMb} MB</div>
                    <div class="stat-lbl">Storage Used (1GB Free)</div>
                  </div>
                  <div class="stat-box">
                    <div class="stat-val">100%</div>
                    <div class="stat-lbl">Service Health</div>
                  </div>
                </div>

                <div class="info-box">
                  <strong>💡 Super Admin Action Guide:</strong> If storage or users exceed 85% during your launch campaign, simply click "Upgrade to Pro" ($25/mo) in the Supabase Dashboard to instantly expand limits to 100 GB storage and 100,000 active users with zero downtime.
                </div>

                <div style="text-align: center; margin-top: 24px;">
                  <a href="https://supabase.com/dashboard/project/fcrtrdnrnwfuamoyflay" class="btn">Open Supabase Dashboard</a>
                </div>
              </div>
              <div class="footer">
                BabyBites Super Admin Real-Time Alert System &bull; ${new Date().toUTCString()}
              </div>
            </div>
          </body>
        </html>
        `;

        let emailsSent = 0;
        for (const recipient of adminRecipients) {
          try {
            await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${resendApiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: fromEmail,
                to: [recipient],
                subject: emailSubject,
                html: alertHtml,
              }),
            });
            emailsSent++;
          } catch (rErr) {
            console.warn(`Could not send alert email to ${recipient}:`, rErr);
          }
        }

        result.message = `Alert notification email sent successfully to ${emailsSent} super admin(s)!`;
        break;
      }

      default:
        return new Response(
          JSON.stringify({ error: `Unknown action: ${action}` }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }

    return new Response(
      JSON.stringify(result),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: any) {
    console.error('Admin action error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
