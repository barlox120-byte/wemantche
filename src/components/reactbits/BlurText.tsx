import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

export interface BlurSegment {
  text: string;
  className?: string;
}

interface BlurTextProps {
  segments: BlurSegment[];
  className?: string;
  delayStep?: number;
}

export function BlurText({ segments, className = '', delayStep = 0.065 }: BlurTextProps) {
  const prefersReducedMotion = useReducedMotion();

  // Flatten segments into words while preserving segment className
  const words: { word: string; className?: string; key: string }[] = [];
  segments.forEach((seg, segIdx) => {
    const parts = seg.text.trim().split(/\s+/);
    parts.forEach((word, wordIdx) => {
      if (word) {
        words.push({
          word,
          className: seg.className,
          key: `${segIdx}-${wordIdx}-${word}`,
        });
      }
    });
  });

  if (prefersReducedMotion) {
    return (
      <h1 className={className}>
        {segments.map((seg, i) => (
          <React.Fragment key={i}>
            <span className={seg.className}>{seg.text}</span>
            {i < segments.length - 1 ? ' ' : ''}
          </React.Fragment>
        ))}
      </h1>
    );
  }

  return (
    <h1 className={className}>
      {words.map((item, index) => (
        <React.Fragment key={item.key}>
          <motion.span
            className={`inline-block will-change-[transform,opacity,filter] ${item.className || ''}`.trim()}
            initial={{ opacity: 0, y: 18, filter: 'blur(10px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{
              duration: 0.55,
              delay: index * delayStep,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {item.word}
          </motion.span>
          {index < words.length - 1 ? ' ' : ''}
        </React.Fragment>
      ))}
    </h1>
  );
}
