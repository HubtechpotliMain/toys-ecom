'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';

export function ContentPageCta() {
  return (
    <section className="relative left-1/2 mt-8 w-screen max-w-[100vw] -translate-x-1/2 overflow-hidden bg-[#FFD400]">
      <div className="container relative z-[1] mx-auto px-4 py-14 text-center md:py-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
        >
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#0B1220] md:text-4xl">
            Ready to start your next toy adventure?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-[#394150]">
            Browse thousands of exciting toys for every age and imagination.
          </p>
          <motion.div className="mt-8 inline-block" whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.98 }}>
            <Link
              href="/products"
              className="inline-flex rounded-full bg-[#0B1220] px-8 py-3.5 text-sm font-semibold text-white"
            >
              Shop Now
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
