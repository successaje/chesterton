import { MotionConfig } from 'motion/react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Agents } from './sections/Agents';
import { Compiler } from './sections/Compiler';
import { Hero } from './sections/Hero';
import { Install } from './sections/Install';
import { Lifecycle } from './sections/Lifecycle';
import { Pillars } from './sections/Pillars';
import { Stories } from './sections/Stories';
import { Surfaces } from './sections/Surfaces';
import { Tour } from './sections/Tour';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header />
      <main id="main">
        <div id="top" />
        <Hero />
        <Stories />
        <Pillars />
        <Compiler />
        <Lifecycle />
        <Tour />
        <Surfaces />
        <Agents />
        <Install />
      </main>
      <Footer />
    </MotionConfig>
  );
}
