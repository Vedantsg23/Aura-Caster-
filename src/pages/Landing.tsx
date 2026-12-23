import { Closing } from '../components/landing/Closing';
import { Hero } from '../components/landing/Hero';
import { Modes } from '../components/landing/Modes';
import { Signs } from '../components/landing/Signs';
import { Ultimates } from '../components/landing/Ultimates';

export default function Landing() {
  return (
    <main>
      <Hero />
      <Modes />
      <Signs />
      <Ultimates />
      <Closing />
    </main>
  );
}
