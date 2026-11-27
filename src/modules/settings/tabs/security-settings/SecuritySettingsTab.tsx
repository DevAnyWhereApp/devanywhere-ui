import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api, readApiJson } from '@/shared/api';
import SettingsCard from '@/modules/settings/SettingsCard';
import SettingsRow from '@/modules/settings/SettingsRow';
import SettingsSection from '@/modules/settings/SettingsSection';
import SettingsToggle from '@/modules/settings/SettingsToggle';

/**
 * Rendered by Settings for the "security" tab. Toggles whether real-account
 * sign-in is required (auth_required app config). Takes effect on the next API
 * call — no restart, and network binding is never touched (trust model, spec
 * §4.6). When enabling leaves this page, the 401 flow lands on SetupForm (only
 * the provisioned system user) or LoginForm (a real account exists); the
 * router location is preserved, so finishing setup returns here.
 */
export default function SecuritySettingsTab() {
  const { t } = useTranslation('settings');
  // Server truth for the toggle; null until the initial read resolves.
  const [authRequired, setAuthRequired] = useState<boolean | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.settings.security()
      .then((response) => readApiJson<{ success: boolean; authRequired: boolean }>(response))
      .then((payload) => {
        if (!cancelled) setAuthRequired(payload.authRequired);
      })
      .catch(() => {
        if (!cancelled) setAuthRequired(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggle = async (next: boolean) => {
    const previous = authRequired;
    setAuthRequired(next); // 乐观更新，服务端拒绝时回滚
    setIsSaving(true);
    setError(null);
    try {
      const response = await api.settings.updateSecurity(next);
      const payload = await readApiJson<{ success: boolean; authRequired: boolean }>(response);
      setAuthRequired(payload.authRequired);
      if (payload.authRequired) {
        // 开启登录是门槛翻转：整页重探测一次，让 needsSetup 把"仅有系统用户"
        // 算对（落 SetupForm 建号而非 LoginForm 死路，预演实测）。设置页路由
        // 保留在地址栏，建号/登录完成后回到本页。
        window.location.reload();
        return;
      }
    } catch (caughtError) {
      setAuthRequired(previous ?? false);
      setError(caughtError instanceof Error ? caughtError.message : String(caughtError));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <SettingsSection title={t('mainTabs.security')}>
        <SettingsCard>
          <SettingsRow
            label={t('security.requireLogin.title')}
            description={t('security.requireLogin.description')}
          >
            <SettingsToggle
              checked={authRequired === true}
              onChange={(value) => void handleToggle(value)}
              ariaLabel={t('security.requireLogin.ariaLabel')}
              disabled={isSaving || authRequired === null}
            />
          </SettingsRow>
        </SettingsCard>
        {error && <p className="px-1 text-sm text-red-500">{error}</p>}
        <p className="px-1 text-xs text-muted-foreground">{t('security.effectiveImmediately')}</p>
      </SettingsSection>
    </div>
  );
}
