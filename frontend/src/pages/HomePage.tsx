import DashboardCarousel from '../components/home/DashboardCarousel';
import HomeContent from '../components/home/HomeContent';
import HomeFooter from '../components/home/HomeFooter';
import HomeHeader from '../components/home/HomeHeader';

export default function HomePage() {
  return (
    <div className="min-h-screen overflow-hidden bg-finno-canvas text-finno-ink">
      <HomeHeader />

      <main>
        <HomeContent />
        <DashboardCarousel />
      </main>

      <HomeFooter />
    </div>
  );
}