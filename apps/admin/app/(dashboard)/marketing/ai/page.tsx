'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { PageHeader } from '@/components/page-header';
import { marketingApi } from '@/lib/api';

export default function MarketingAiPage() {
  const [goal, setGoal] = useState('');
  const [campaignName, setCampaignName] = useState('');
  const [result, setResult] = useState<unknown>(null);

  const campaignMutation = useMutation({
    mutationFn: () => marketingApi.aiCampaign({ name: campaignName, goal, channels: ['email', 'sms'] }),
    onSuccess: (res) => setResult(res.data),
  });

  const segmentMutation = useMutation({
    mutationFn: () => marketingApi.aiSegments({ goal }),
    onSuccess: (res) => setResult(res.data),
  });

  const offerMutation = useMutation({
    mutationFn: () => marketingApi.aiOffers({ goal, averageOrderValue: '1500' }),
    onSuccess: (res) => setResult(res.data),
  });

  return (
    <>
      <PageHeader
        title="AI Marketing"
        description="AI-powered campaign generation, copywriting, segmentation, and offer suggestions"
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Generate Campaign</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Input placeholder="Campaign name" value={campaignName} onChange={(e) => setCampaignName(e.target.value)} />
            <Input placeholder="Campaign goal (e.g. Diwali sale for new customers)" value={goal} onChange={(e) => setGoal(e.target.value)} />
            <Button
              onClick={() => campaignMutation.mutate()}
              disabled={!campaignName || !goal || campaignMutation.isPending}
            >
              {campaignMutation.isPending ? 'Generating…' : 'Generate Campaign Package'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">AI Segmentation</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Input placeholder="Segmentation goal" value={goal} onChange={(e) => setGoal(e.target.value)} />
            <Button onClick={() => segmentMutation.mutate()} disabled={!goal || segmentMutation.isPending}>
              {segmentMutation.isPending ? 'Analyzing…' : 'Suggest Segments'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Offer Recommendations</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Input placeholder="Offer goal" value={goal} onChange={(e) => setGoal(e.target.value)} />
            <Button onClick={() => offerMutation.mutate()} disabled={!goal || offerMutation.isPending}>
              {offerMutation.isPending ? 'Thinking…' : 'Suggest Offers'}
            </Button>
          </CardContent>
        </Card>
      </div>

      {!!result && (
        <Card className="mt-6">
          <CardHeader><CardTitle className="text-base">AI Output</CardTitle></CardHeader>
          <CardContent>
            <pre className="whitespace-pre-wrap text-sm text-muted-foreground">{JSON.stringify(result, null, 2)}</pre>
          </CardContent>
        </Card>
      )}
    </>
  );
}
