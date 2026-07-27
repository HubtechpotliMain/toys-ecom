import { Search } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function SearchPlatformSuggestionsPage() {
  return (
    <EnterpriseModulePage
      title="Search Suggestions"
      description="Query suggestions, autocomplete tuning, and popular search terms."
      icon={Search}
      emptyTitle="No suggestion rules"
      emptyDescription="Search suggestions are derived from analytics and synonym configuration. Review top queries on Search Analytics and add synonyms for common misspellings."
      primaryAction={{ href: '/search-platform', label: 'Search analytics' }}
      related={[
        { href: '/search-platform/synonyms', label: 'Synonyms' },
        { href: '/search-platform/index', label: 'Search index' },
      ]}
    />
  );
}
