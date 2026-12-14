import SentinelWorkspace from '@/components/SentinelWorkspace';

export const metadata = {
  title: 'Sentinel by Rexillar · Pre-merge Policy Regression Review',
  description:
    'Review the customer impact of a policy documentation pull request before merging it.',
};

export default function SentinelPage() {
  return <SentinelWorkspace />;
}
