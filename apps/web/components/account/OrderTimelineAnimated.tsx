'use client';

import type { OrderStatusEvent } from '@repo/types';
import { motion, useReducedMotion } from 'framer-motion';
import { OrderTimeline } from './OrderTimeline';

interface OrderTimelineAnimatedProps {
  events: OrderStatusEvent[];
  currentStatus: string;
}

export function OrderTimelineAnimated({ events, currentStatus }: OrderTimelineAnimatedProps) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <OrderTimeline events={events} currentStatus={currentStatus} />;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      aria-live="polite"
    >
      <OrderTimeline events={events} currentStatus={currentStatus} />
    </motion.div>
  );
}
