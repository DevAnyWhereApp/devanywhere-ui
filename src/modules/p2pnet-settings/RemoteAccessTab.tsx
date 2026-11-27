import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useTranslation } from 'react-i18next';
import { MonitorSmartphone, Power, RefreshCw, Trash2 } from 'lucide-react';

import { SettingsSection } from '@/modules/settings';
import { Button, Input } from '@/shared/ui';
import { cn } from '@/shared/utils';
import { useRemoteAccess } from '@/modules/p2pnet-settings/useRemoteAccess';

/** Rendered by Settings as the "remoteAccess" tab: the p2p-net engine's account,
 * pairing, devices, network and services panel (二期 W1-T1, spec
 * 2026-10-28-w1t1). All data comes from the daemon via /api/p2p; this component
 * holds no credentials. */
export default function RemoteAccessTab() {
  const { t } = useTranslation('settings');
  const { state, load, login, logout, unbindDevice, issuePairTicket, dismissPairTicket, restartEngine } = useRemoteAccess();

  if (state.phase === 'loading') {
    return (
      <div className="space-y-6">
        <div className="h-28 w-full animate-pulse rounded-xl bg-muted" />
        <div className="h-40 w-full animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (state.phase === 'daemon-down') {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-muted/30 px-6 py-12 text-center">
        <MonitorSmartphone className="h-10 w-10 text-muted-foreground" />
        <div>
          <p className="text-sm font-medium text-foreground">{t('remoteAccess.daemonDown.title')}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t('remoteAccess.daemonDown.description')}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" />
          {t('remoteAccess.retry')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {state.error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {state.error}
        </div>
      )}
      <AccountCard
        account={state.account}
        loggedOut={state.loggedOut}
        engineOutdated={state.engineOutdated}
        busy={state.busy}
        onLogin={login}
        onLogout={logout}
      />
      <PairingCard
        loggedOut={state.loggedOut}
        engineOutdated={state.engineOutdated}
        busy={state.busy}
        ticket={state.pairTicket}
        onIssue={issuePairTicket}
        onDismiss={dismissPairTicket}
      />
      <DevicesCard
        devices={state.devices}
        selfDeviceId={state.selfDeviceId}
        loggedOut={state.loggedOut}
        engineOutdated={state.engineOutdated}
        busy={state.busy}
        onUnbind={unbindDevice}
      />
      <NetworkCard status={state.status} restarting={state.restarting} busy={state.busy} onRestart={restartEngine} />
      <ServicesCard services={state.services} />
    </div>
  );
}

function AccountCard(props: {
  account: ReturnType<typeof useRemoteAccess>['state']['account'];
  loggedOut: boolean;
  engineOutdated: boolean;
  busy: boolean;
  onLogin: (email: string, password: string) => Promise<boolean>;
  onLogout: () => Promise<boolean>;
}) {
  const { t } = useTranslation('settings');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <SettingsSection title={t('remoteAccess.account.title')}>
      <div className="rounded-xl border border-border p-4">
        {props.loggedOut ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void props.onLogin(email.trim(), password);
            }}
          >
            <Input
              type="email"
              required
              autoComplete="email"
              placeholder={t('remoteAccess.account.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              type="password"
              required
              autoComplete="current-password"
              placeholder={t('remoteAccess.account.passwordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button type="submit" disabled={props.busy || !email.trim() || !password}>
              {t('remoteAccess.account.login')}
            </Button>
          </form>
        ) : props.engineOutdated ? (
          <p className="text-sm text-muted-foreground">{t('remoteAccess.engineOutdated')}</p>
        ) : props.account ? (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{props.account.email}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {props.account.isOwner
                  ? t('remoteAccess.account.planOwner')
                  : props.account.plan && props.account.plan !== 'free'
                    ? t('remoteAccess.account.planPaid', { plan: props.account.plan.toUpperCase() })
                    : t('remoteAccess.account.planFree')}
              </p>
            </div>
            <Button variant="outline" size="sm" disabled={props.busy} onClick={() => void props.onLogout()}>
              <Power className="h-4 w-4" />
              {t('remoteAccess.account.logout')}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t('remoteAccess.unavailable')}</p>
        )}
      </div>
    </SettingsSection>
  );
}

function PairingCard(props: {
  loggedOut: boolean;
  engineOutdated: boolean;
  busy: boolean;
  ticket: { url: string; expiresAt: string } | null;
  onIssue: () => Promise<boolean>;
  onDismiss: () => void;
}) {
  const { t } = useTranslation('settings');
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setQr(null);
    if (props.ticket) {
      void QRCode.toDataURL(props.ticket.url, { margin: 1, width: 192 }).then((url) => {
        if (!cancelled) setQr(url);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [props.ticket]);

  return (
    <SettingsSection title={t('remoteAccess.pairing.title')} description={t('remoteAccess.pairing.description')}>
      <div className="rounded-xl border border-border p-4">
        {props.ticket ? (
          <div className="flex flex-col items-center gap-3">
            {qr ? (
              <img src={qr} alt={t('remoteAccess.pairing.qrAlt')} className="h-48 w-48 rounded-lg" />
            ) : (
              <div className="h-48 w-48 animate-pulse rounded-lg bg-muted" />
            )}
            <p className="text-xs text-muted-foreground">
              {t('remoteAccess.pairing.expiresAt', { time: new Date(props.ticket.expiresAt).toLocaleString() })}
            </p>
            <Button variant="outline" size="sm" onClick={props.onDismiss}>
              {t('remoteAccess.pairing.done')}
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            disabled={props.busy || props.loggedOut || props.engineOutdated}
            onClick={() => void props.onIssue()}
          >
            {t('remoteAccess.pairing.issue')}
          </Button>
        )}
      </div>
    </SettingsSection>
  );
}

function DevicesCard(props: {
  devices: ReturnType<typeof useRemoteAccess>['state']['devices'];
  selfDeviceId: string | null;
  loggedOut: boolean;
  engineOutdated: boolean;
  busy: boolean;
  onUnbind: (deviceId: string) => Promise<boolean>;
}) {
  const { t } = useTranslation('settings');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  return (
    <SettingsSection title={t('remoteAccess.devices.title')}>
      <div className="overflow-hidden rounded-xl border border-border">
        {props.engineOutdated ? (
          <p className="p-4 text-sm text-muted-foreground">{t('remoteAccess.engineOutdated')}</p>
        ) : props.devices.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            {props.loggedOut ? t('remoteAccess.devices.loginRequired') : t('remoteAccess.devices.empty')}
          </p>
        ) : (
          props.devices.map((d) => {
            const isSelf = d.deviceId === props.selfDeviceId;
            const confirming = confirmingId === d.deviceId;
            return (
              <div
                key={d.deviceId}
                className="flex items-center justify-between gap-3 border-b border-border/50 px-4 py-3 last:border-b-0"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={cn('h-2 w-2 flex-shrink-0 rounded-full', d.online ? 'bg-green-500' : 'bg-muted-foreground/40')} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {d.hostname || d.deviceId.slice(0, 8)}
                      {isSelf && (
                        <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {t('remoteAccess.devices.self')}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t(`remoteAccess.devices.role.${d.role}`, { defaultValue: d.role })}
                      {' · '}
                      {d.online ? t('remoteAccess.devices.online') : t('remoteAccess.devices.offline')}
                    </p>
                  </div>
                </div>
                {confirming ? (
                  <div className="flex flex-shrink-0 items-center gap-2">
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={props.busy}
                      onClick={() => {
                        setConfirmingId(null);
                        void props.onUnbind(d.deviceId);
                      }}
                    >
                      {t('remoteAccess.devices.confirmUnbind')}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmingId(null)}>
                      {t('remoteAccess.devices.cancel')}
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={props.busy || isSelf}
                    title={isSelf ? t('remoteAccess.devices.selfHint') : undefined}
                    onClick={() => setConfirmingId(d.deviceId)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            );
          })
        )}
      </div>
    </SettingsSection>
  );
}

function NetworkCard(props: {
  status: ReturnType<typeof useRemoteAccess>['state']['status'];
  restarting: boolean;
  busy: boolean;
  onRestart: () => Promise<boolean>;
}) {
  const { t } = useTranslation('settings');
  const [confirming, setConfirming] = useState(false);
  const status = props.status;
  const signaling = status?.signaling ?? null;
  const legs = signaling ? `${signaling.legsOpen ?? 0}/${signaling.legsTotal ?? 0}` : null;
  return (
    <SettingsSection title={t('remoteAccess.network.title')}>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border/50">
        <NetworkFact label={t('remoteAccess.network.version')} value={status?.version ?? '—'} />
        <NetworkFact label={t('remoteAccess.network.mode')} value={status?.mode ?? '—'} />
        <NetworkFact
          label={t('remoteAccess.network.signaling')}
          value={signaling ? t('remoteAccess.network.signalingLegs', { legs }) : '—'}
        />
        <NetworkFact
          label={t('remoteAccess.network.pathType')}
          value={status?.dataPlane?.totals?.pathType ?? '—'}
        />
      </div>
      <div className="flex items-center gap-2">
        {props.restarting ? (
          <p className="text-sm text-muted-foreground">{t('remoteAccess.network.restarting')}</p>
        ) : confirming ? (
          <>
            <Button
              variant="destructive"
              size="sm"
              disabled={props.busy}
              onClick={() => {
                setConfirming(false);
                void props.onRestart();
              }}
            >
              {t('remoteAccess.network.confirmRestart')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              {t('remoteAccess.devices.cancel')}
            </Button>
          </>
        ) : (
          <Button variant="outline" size="sm" disabled={props.busy} onClick={() => setConfirming(true)}>
            <RefreshCw className="h-4 w-4" />
            {t('remoteAccess.network.restart')}
          </Button>
        )}
      </div>
    </SettingsSection>
  );
}

function NetworkFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-background px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

function ServicesCard({ services }: { services: ReturnType<typeof useRemoteAccess>['state']['services'] }) {
  const { t } = useTranslation('settings');
  return (
    <SettingsSection title={t('remoteAccess.services.title')}>
      <div className="overflow-hidden rounded-xl border border-border">
        {services.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t('remoteAccess.services.empty')}</p>
        ) : (
          services.map((s) => (
            <div key={s.url} className="flex items-center justify-between gap-3 border-b border-border/50 px-4 py-3 last:border-b-0">
              <p className="truncate text-sm font-medium text-foreground">{s.name}</p>
              <p className="truncate text-xs text-muted-foreground">{s.url}</p>
            </div>
          ))
        )}
      </div>
    </SettingsSection>
  );
}
