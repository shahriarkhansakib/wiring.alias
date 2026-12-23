import { getTranslations } from 'next-intl/server';
import { screenMetadata } from '@/components/shell/screen-metadata';
import { isApiUuid } from '@/lib/client-campaigns-api';
import { DemoClientCampaignWorkspace } from './_components/client-campaign-workspace';
import { ClientCampaigns } from './_components/client-campaigns';

export const generateMetadata = () => screenMetadata('appCampaigns');

/**
 * The client's campaigns (`/app/campaigns`):
 * - By default (and with `?org=<uuid>`), reads the real REST API (`ClientCampaigns`).
 * - With a legacy demo slug (`?org=org-...` or `?run=run-...`), opens `DemoClientCampaignWorkspace`
 *   so still-mocked brief/plan/creatives flows keep working until B3 migrates them.
 */
export default async function ClientCampaignsPage({ searchParams }: PageProps<'/app/campaigns'>) {
  const [t, { org, run, step }] = await Promise.all([
    getTranslations('screens.titles'),
    searchParams,
  ]);
  const orgParam = typeof org === 'string' && org.length > 0 ? org : null;
  const runParam = typeof run === 'string' && run.length > 0 ? run : null;
  const stepParam = typeof step === 'string' ? step : null;

  const isLegacyDemoOrg = orgParam !== null && !isApiUuid(orgParam);
  const isLegacyDemoRun = runParam !== null && !isApiUuid(runParam);

  if (isLegacyDemoOrg || isLegacyDemoRun) {
    return (
      <DemoClientCampaignWorkspace
        organisationId={isLegacyDemoOrg ? orgParam : undefined}
        runId={isLegacyDemoRun ? runParam : undefined}
        initialStep={stepParam}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('appCampaigns')}</h1>
      <ClientCampaigns initialOrgId={orgParam} />
    </div>
  );
}
