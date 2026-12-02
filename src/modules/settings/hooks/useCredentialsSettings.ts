import { useCallback, useEffect, useState } from 'react';

import { requestConfirm } from '@/m3x/overlays/feedback';
import { api } from '@/shared/api';
import type { GithubCredentialItem } from '@/shared/types';

type GithubCredentialsResponse = {
  credentials?: GithubCredentialItem[];
  success?: boolean;
  error?: string;
};

type UseCredentialsSettingsArgs = {
  confirmDeleteGithubCredentialText: string;
};

const getApiError = (payload: { error?: string } | undefined, fallback: string) => (
  payload?.error || fallback
);

export function useCredentialsSettings({
  confirmDeleteGithubCredentialText,
}: UseCredentialsSettingsArgs) {
  const [githubCredentials, setGithubCredentials] = useState<GithubCredentialItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [showNewGithubForm, setShowNewGithubForm] = useState(false);
  const [newGithubName, setNewGithubName] = useState('');
  const [newGithubToken, setNewGithubToken] = useState('');
  const [newGithubDescription, setNewGithubDescription] = useState('');

  const [showNewTokenPlainText, setShowNewTokenPlainText] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);

      const credentialsResponse = await api.settings.credentials('github_token');
      const credentialsPayload = await credentialsResponse.json() as GithubCredentialsResponse;

      setGithubCredentials(credentialsPayload.credentials || []);
    } catch (error) {
      console.error('Error fetching settings:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const createGithubCredential = useCallback(async () => {
    if (!newGithubName.trim() || !newGithubToken.trim()) {
      return;
    }

    try {
      const response = await api.settings.createCredential({
        credentialName: newGithubName.trim(),
        credentialType: 'github_token',
        credentialValue: newGithubToken,
        description: newGithubDescription.trim(),
      });

      const payload = await response.json() as GithubCredentialsResponse;
      if (!response.ok || !payload.success) {
        console.error('Error creating GitHub credential:', getApiError(payload, 'Failed to create GitHub credential'));
        return;
      }

      setNewGithubName('');
      setNewGithubToken('');
      setNewGithubDescription('');
      setShowNewGithubForm(false);
      setShowNewTokenPlainText(false);
      await fetchData();
    } catch (error) {
      console.error('Error creating GitHub credential:', error);
    }
  }, [fetchData, newGithubDescription, newGithubName, newGithubToken]);

  const deleteGithubCredential = useCallback(async (credentialId: string) => {
    // 第 7 期任务 7.5（统一反馈）：删除确认从原生 confirm 换成 requestConfirm（Esc=取消）。
    // 注入的 confirmDeleteGithubCredentialText 仍是确认正文（旧壳传 i18n 值、m3x SettingsDialog
    // 传字面量，两壳调用方零改动）；拒绝则不发删除请求。
    if (!(await requestConfirm({
      ariaLabel: confirmDeleteGithubCredentialText,
      title: '删除 GitHub 令牌',
      body: confirmDeleteGithubCredentialText,
      confirmLabel: '删除',
    }))) {
      return;
    }

    try {
      const response = await api.settings.deleteCredential(credentialId);

      if (!response.ok) {
        const payload = await response.json() as GithubCredentialsResponse;
        console.error('Error deleting GitHub credential:', getApiError(payload, 'Failed to delete GitHub credential'));
        return;
      }

      await fetchData();
    } catch (error) {
      console.error('Error deleting GitHub credential:', error);
    }
  }, [confirmDeleteGithubCredentialText, fetchData]);

  const toggleGithubCredential = useCallback(async (credentialId: string, isActive: boolean) => {
    try {
      const response = await api.settings.toggleCredential(credentialId, !isActive);

      if (!response.ok) {
        const payload = await response.json() as GithubCredentialsResponse;
        console.error('Error toggling GitHub credential:', getApiError(payload, 'Failed to toggle GitHub credential'));
        return;
      }

      await fetchData();
    } catch (error) {
      console.error('Error toggling GitHub credential:', error);
    }
  }, [fetchData]);

  const cancelNewGithubForm = useCallback(() => {
    setShowNewGithubForm(false);
    setNewGithubName('');
    setNewGithubToken('');
    setNewGithubDescription('');
    setShowNewTokenPlainText(false);
  }, []);

  const toggleNewGithubTokenVisibility = useCallback(() => {
    setShowNewTokenPlainText((previous) => !previous);
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  return {
    githubCredentials,
    loading,
    showNewGithubForm,
    setShowNewGithubForm,
    newGithubName,
    setNewGithubName,
    newGithubToken,
    setNewGithubToken,
    newGithubDescription,
    setNewGithubDescription,
    showNewTokenPlainText,
    createGithubCredential,
    deleteGithubCredential,
    toggleGithubCredential,
    cancelNewGithubForm,
    toggleNewGithubTokenVisibility,
  };
}
