import { useState, useRef, useEffect, MouseEvent } from "react";
import { Bot, Zap, ArrowRight, ShieldAlert, Cpu } from "lucide-react";

interface LoginPageProps {
  onLogin: (username: string) => void;
}

export default function LoginPage({ onLogin }: LoginPageProps) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [isTransitioning, setIsTransitioning] = useState(false);
  
  const cardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Mouse tilt variables
  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const card = cardRef.current;
    if (!card) return;

    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const xc = rect.width / 2;
    const yc = rect.height / 2;

    const angleX = -(y - yc) / 12; // tilt angle X
    const angleY = (x - xc) / 12; // tilt angle Y

    card.style.transform = `rotateX(${angleX}deg) rotateY(${angleY}deg)`;
  };

  const handleMouseLeave = () => {
    const card = cardRef.current;
    if (!card) return;
    card.style.transform = `rotateX(0deg) rotateY(0deg)`;
  };

  // Canvas 3D Particles Animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", handleResize);

    // Particle class
    class Particle {
      x: number;
      y: number;
      z: number;
      ox: number;
      oy: number;
      oz: number;
      size: number;
      color: string;

      constructor() {
        this.x = (Math.random() - 0.5) * 2000;
        this.y = (Math.random() - 0.5) * 2000;
        this.z = Math.random() * 2000;
        this.ox = this.x;
        this.oy = this.y;
        this.oz = this.z;
        this.size = Math.random() * 2 + 1;
        this.color = Math.random() > 0.5 ? "rgba(124, 58, 237, 0.4)" : "rgba(6, 182, 212, 0.4)";
      }

      update() {
        this.z -= 2.5; // Move towards camera
        if (this.z <= 0) {
          this.z = 2000; // Reset back
        }
      }

      draw(ctx: CanvasRenderingContext2D) {
        const focalLength = 350;
        const scale = focalLength / (focalLength + this.z);
        const px = this.x * scale + width / 2;
        const py = this.y * scale + height / 2;

        if (px >= 0 && px <= width && py >= 0 && py <= height) {
          ctx.beginPath();
          ctx.arc(px, py, this.size * scale * 2, 0, Math.PI * 2);
          ctx.fillStyle = this.color;
          ctx.shadowBlur = 10 * scale;
          ctx.shadowColor = this.color;
          ctx.fill();
          ctx.shadowBlur = 0; // reset
        }
      }
    }

    const particles: Particle[] = Array.from({ length: 140 }, () => new Particle());

    const animate = () => {
      ctx.fillStyle = "rgba(10, 14, 26, 0.2)"; // Fade trail
      ctx.fillRect(0, 0, width, height);

      // Draw vertical grid lines to look like 3D floor/ceiling
      ctx.strokeStyle = "rgba(124, 58, 237, 0.04)";
      ctx.lineWidth = 1;
      const gridCount = 20;
      for (let i = 0; i <= gridCount; i++) {
        const xOffset = (i / gridCount) * width;
        ctx.beginPath();
        ctx.moveTo(xOffset, 0);
        ctx.lineTo(xOffset, height);
        ctx.stroke();
      }

      // Update & Draw particles
      particles.forEach((p) => {
        p.update();
        p.draw(ctx);
      });

      animationFrameId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsTransitioning(true);
    setTimeout(() => {
      onLogin("demo-user");
    }, 800); // Allow exit transition to play
  };

  return (
    <div className={`relative min-h-screen w-full flex items-center justify-center overflow-hidden bg-[#0A0E1A] transition-all duration-1000 ${
      isTransitioning ? "opacity-0 scale-95 pointer-events-none" : "opacity-100 scale-100"
    }`}>
      {/* 3D Canvas Background */}
      <canvas ref={canvasRef} className="absolute inset-0 z-0 pointer-events-none" />

      {/* Grid Overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#0000000a_1px,transparent_1px),linear-gradient(to_bottom,#0000000a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] pointer-events-none z-0" />

      {/* Neon Blur Orbs */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-[35rem] h-[35rem] rounded-full bg-violet-600/10 blur-[120px] pointer-events-none z-0 animate-pulse" />
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-[35rem] h-[35rem] rounded-full bg-cyan-500/10 blur-[120px] pointer-events-none z-0 animate-pulse" style={{ animationDelay: "2s" }} />

      {/* Main Perspective Container */}
      <div 
        className="w-full max-w-lg mx-4 z-10"
        style={{ perspective: "1000px" }}
      >
        {/* Tilting Glassmorphic Card */}
        <div
          ref={cardRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="relative bg-[#111827]/60 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-[0_0_50px_rgba(124,58,237,0.15)] transition-transform duration-100 ease-out select-none"
          style={{ transformStyle: "preserve-3d" }}
        >
          {/* Card Glow Highlight */}
          <div className="absolute -inset-px bg-gradient-to-r from-violet-600 to-cyan-500 rounded-3xl opacity-20 group-hover:opacity-100 blur transition duration-1000 pointer-events-none z-0" />

          {/* Floating Logo Badge */}
          <div 
            className="flex justify-center mb-6"
            style={{ transform: "translateZ(60px)" }}
          >
            <div className="relative group">
              <div className="absolute -inset-1.5 bg-gradient-to-r from-violet-600 to-cyan-500 rounded-2xl blur-md opacity-75 group-hover:opacity-100 transition duration-500" />
              <div className="relative w-16 h-16 bg-[#0A0E1A] border border-violet-500/30 rounded-2xl flex items-center justify-center shadow-inner">
                <Bot className="w-8 h-8 text-cyan-400" />
              </div>
            </div>
          </div>

          {/* Heading */}
          <div 
            className="text-center mb-8"
            style={{ transform: "translateZ(45px)" }}
          >
            <h1 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
              METHOS
            </h1>
            <p className="text-sm text-cyan-400/80 mt-2 font-mono tracking-widest uppercase text-center w-full">
              Next-Gen SSE Streaming Gate
            </p>
          </div>

          {/* Form */}
          <form 
            onSubmit={handleSubmit}
            className="space-y-6"
            style={{ transform: "translateZ(30px)" }}
          >
            {/* Action button */}
            <button
              type="submit"
              className="relative w-full group overflow-hidden rounded-xl p-px font-semibold focus:outline-none cursor-pointer"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-violet-600 to-cyan-500 rounded-xl transition duration-500" />
              <span className="relative flex items-center justify-center gap-2 bg-[#111827] hover:bg-transparent rounded-[11px] px-6 py-4 text-white transition-colors duration-300">
                <span>GET STARTED</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </button>
          </form>

          {/* Bottom Diagnostics Panel */}
          <div 
            className="mt-8 pt-6 border-t border-white/5 flex justify-between items-center text-[10px] font-mono text-slate-500"
            style={{ transform: "translateZ(20px)" }}
          >
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-lime-500 animate-pulse" />
              <span>COGNITIVE: ONLINE</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-violet-500" />
              <span>SECURE COMPILING</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
