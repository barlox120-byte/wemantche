import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';

interface SpotlightTiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
}

export function SpotlightTiltCard({
  children,
  className = '',
  maxTilt = 8,
}: SpotlightTiltCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [spotPos, setSpotPos] = useState({ x: 50, y: 50, active: false });

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rawScale = useMotionValue(1);

  const springConfig = { damping: 22, stiffness: 240, mass: 0.6 };
  const rotateX = useSpring(rawRotateX, springConfig);
  const rotateY = useSpring(rawRotateY, springConfig);
  const scale = useSpring(rawScale, springConfig);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const node = cardRef.current;
    if (!node) return;

    const rect = node.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    setSpotPos({ x: px, y: py, active: true });

    if (!prefersReducedMotion) {
      const normX = (e.clientX - rect.left) / rect.width - 0.5;
      const normY = (e.clientY - rect.top) / rect.height - 0.5;
      rawRotateX.set(-normY * maxTilt * 2);
      rawRotateY.set(normX * maxTilt * 2);
      rawScale.set(1.018);
    }
  };

  const handlePointerLeave = () => {
    setSpotPos(prev => ({ ...prev, active: false }));
    rawRotateX.set(0);
    rawRotateY.set(0);
    rawScale.set(1);
  };

  return (
    <div className="hero-tilt-perspective">
      <motion.div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={
          prefersReducedMotion
            ? undefined
            : {
                rotateX,
                rotateY,
                scale,
                transformStyle: 'preserve-3d',
              }
        }
        className={`hero-spotlight-card ${spotPos.active ? 'is-hovered' : ''} ${className}`.trim()}
      >
        <div
          className="hero-spotlight-glow"
          aria-hidden="true"
          style={{
            opacity: spotPos.active ? 1 : 0,
            background: `radial-gradient(280px circle at ${spotPos.x}% ${spotPos.y}%, rgba(13, 110, 253, 0.16), rgba(74, 143, 212, 0.06) 45%, transparent 75%)`,
          }}
        />
        <div className="hero-spotlight-inner">{children}</div>
      </motion.div>
    </div>
  );
}
