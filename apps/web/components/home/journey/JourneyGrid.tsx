import { JourneyCard } from '@/components/home/journey/JourneyCard';
import { JOURNEY_PLATFORMS } from '@/components/home/journey/journey-data';

export function JourneyGrid() {
  return (
    <ul
      className="mt-12 grid list-none grid-cols-1 gap-6 md:mt-14 md:grid-cols-2 md:gap-7 lg:mt-16 lg:grid-cols-4 lg:gap-6 xl:gap-8"
      role="list"
    >
      {JOURNEY_PLATFORMS.map((platform) => (
        <li key={platform.id} className="min-w-0">
          <JourneyCard platform={platform} />
        </li>
      ))}
    </ul>
  );
}
