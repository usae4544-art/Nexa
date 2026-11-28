import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { AudioAnalysis } from '../types';

interface Planet3DProps {
  audioAnalysis?: AudioAnalysis;
  isBroadcasting?: boolean;
  isListening?: boolean;
  className?: string;
}

export const Planet3D: React.FC<Planet3DProps> = ({
  audioAnalysis,
  isBroadcasting = false,
  isListening = false,
  className = ''
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const audioAnalysisRef = useRef<AudioAnalysis | undefined>(audioAnalysis);
  const isBroadcastingRef = useRef<boolean>(isBroadcasting);
  const isListeningRef = useRef<boolean>(isListening);

  // Sync props to refs without re-mounting the Three.js scene
  useEffect(() => {
    audioAnalysisRef.current = audioAnalysis;
  }, [audioAnalysis]);

  useEffect(() => {
    isBroadcastingRef.current = isBroadcasting;
  }, [isBroadcasting]);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let animationFrameId: number;
    let renderer: THREE.WebGLRenderer | null = null;
    let isDisposed = false;

    try {
      const width = Math.max(container.clientWidth || window.innerWidth, 320);
      const height = Math.max(container.clientHeight || window.innerHeight, 320);

      // 1. Scene, Camera, Renderer with fail-safe WebGL initialization
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
      camera.position.set(0, 0, 7.5);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.2;

      // Add canvas to container
      container.appendChild(renderer.domElement);

      // 2. Procedural Planet Texture Generation (Continents, oceans, cybernetic grid)
      const createPlanetTexture = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        if (!ctx) return new THREE.Texture();

        // Deep space ocean base
        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, '#06131c');
        grad.addColorStop(0.5, '#040d14');
        grad.addColorStop(1, '#02070a');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1024, 512);

        // Continent shapes with emerald/cyan bio-luminescence
        ctx.fillStyle = '#0d382d';
        for (let i = 0; i < 48; i++) {
          const cx = Math.random() * 1024;
          const cy = 60 + Math.random() * 390;
          const r = 30 + Math.random() * 85;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();

          for (let j = 0; j < 4; j++) {
            ctx.beginPath();
            ctx.arc(cx + (Math.random() - 0.5) * 80, cy + (Math.random() - 0.5) * 80, r * 0.45, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // High-tech glowing node points (SoundLink acoustic grid points)
        ctx.fillStyle = '#10b981';
        ctx.shadowColor = '#34d399';
        ctx.shadowBlur = 10;
        for (let i = 0; i < 90; i++) {
          ctx.beginPath();
          ctx.arc(Math.random() * 1024, Math.random() * 512, 1.8 + Math.random() * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Cybernetic grid lines
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.08)';
        ctx.lineWidth = 1;
        ctx.shadowBlur = 0;
        for (let y = 32; y < 512; y += 48) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(1024, y);
          ctx.stroke();
        }
        for (let x = 32; x < 1024; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, 512);
          ctx.stroke();
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        return texture;
      };

      const planetTexture = createPlanetTexture();

      // 3. Planet Group
      const planetGroup = new THREE.Group();
      scene.add(planetGroup);

      planetGroup.rotation.z = (23.5 * Math.PI) / 180;
      planetGroup.position.set(0, 0, 0);

      // Planet Core Sphere
      const planetGeo = new THREE.SphereGeometry(2.1, 48, 48);
      const planetMat = new THREE.MeshStandardMaterial({
        map: planetTexture,
        roughness: 0.65,
        metalness: 0.25,
      });
      const planetMesh = new THREE.Mesh(planetGeo, planetMat);
      planetGroup.add(planetMesh);

      // Clouds Layer
      const cloudsGeo = new THREE.SphereGeometry(2.13, 36, 36);
      const cloudsMat = new THREE.MeshStandardMaterial({
        color: 0x6ee7b7,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        wireframe: true,
      });
      const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
      planetGroup.add(cloudsMesh);

      // Atmosphere Fresnel Glow
      const atmosGeo = new THREE.SphereGeometry(2.28, 36, 36);
      const atmosMat = new THREE.ShaderMaterial({
        vertexShader: `
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vNormal;
          uniform vec3 uColor;
          uniform float uIntensity;
          void main() {
            float intensity = pow(0.65 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.2) * uIntensity;
            gl_FragColor = vec4(uColor, 1.0) * intensity;
          }
        `,
        uniforms: {
          uColor: { value: new THREE.Color(0x10b981) },
          uIntensity: { value: 1.2 }
        },
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        transparent: true
      });
      const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
      planetGroup.add(atmosMesh);

      // 4. Futuristic Planetary Orbit Rings
      const ringGeo = new THREE.RingGeometry(2.7, 3.8, 48);
      ringGeo.rotateX(Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35,
        wireframe: true,
        blending: THREE.AdditiveBlending
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      planetGroup.add(ringMesh);

      const outerRingGeo = new THREE.RingGeometry(4.1, 4.25, 36);
      outerRingGeo.rotateX(Math.PI / 2);
      const outerRingMat = new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.25,
        wireframe: true,
        blending: THREE.AdditiveBlending
      });
      const outerRingMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
      planetGroup.add(outerRingMesh);

      // 5. Orbiting Satellites
      const satelliteCount = 6;
      const satellites: THREE.Mesh[] = [];
      for (let i = 0; i < satelliteCount; i++) {
        const satGeo = new THREE.SphereGeometry(0.07, 12, 12);
        const satMat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x34d399 : 0x38bdf8,
          wireframe: false
        });
        const sat = new THREE.Mesh(satGeo, satMat);
        satellites.push(sat);
        scene.add(sat);
      }

      // 6. Ambient Space Particle Dust
      const particleCount = 350;
      const particleGeo = new THREE.BufferGeometry();
      const particlePositions = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount * 3; i += 3) {
        particlePositions[i] = (Math.random() - 0.5) * 25;
        particlePositions[i + 1] = (Math.random() - 0.5) * 20;
        particlePositions[i + 2] = (Math.random() - 0.5) * 25;
      }
      particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
      const particleMat = new THREE.PointsMaterial({
        color: 0xa7f3d0,
        size: 0.045,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending
      });
      const particles = new THREE.Points(particleGeo, particleMat);
      scene.add(particles);

      // 7. Lighting
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
      scene.add(ambientLight);

      const dirLight = new THREE.DirectionalLight(0xa7f3d0, 2.2);
      dirLight.position.set(5, 3, 5);
      scene.add(dirLight);

      const blueRimLight = new THREE.DirectionalLight(0x06b6d4, 1.8);
      blueRimLight.position.set(-5, -2, -4);
      scene.add(blueRimLight);

      // 8. Interaction handling
      let targetRotationX = 0;
      let targetRotationY = 0;
      let mouseX = 0;
      let mouseY = 0;
      let scrollYProgress = 0;
      let targetScrollY = 0;

      const handlePointerMove = (e: MouseEvent | TouchEvent) => {
        if ('touches' in e && e.touches.length > 0) {
          mouseX = (e.touches[0].clientX / window.innerWidth) * 2 - 1;
          mouseY = -(e.touches[0].clientY / window.innerHeight) * 2 + 1;
        } else if ('clientX' in e) {
          mouseX = (e.clientX / window.innerWidth) * 2 - 1;
          mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
        }
        targetRotationY = mouseX * 0.4;
        targetRotationX = -mouseY * 0.3;
      };

      const handleScroll = () => {
        const winScroll = window.scrollY || document.documentElement.scrollTop || 0;
        targetScrollY = winScroll * 0.0025;
      };

      window.addEventListener('mousemove', handlePointerMove, { passive: true });
      window.addEventListener('touchmove', handlePointerMove, { passive: true });
      window.addEventListener('scroll', handleScroll, { passive: true, capture: true });

      const handleResize = () => {
        if (!container || !renderer) return;
        const newWidth = Math.max(container.clientWidth || window.innerWidth, 320);
        const newHeight = Math.max(container.clientHeight || window.innerHeight, 320);
        camera.aspect = newWidth / newHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(newWidth, newHeight);
      };

      window.addEventListener('resize', handleResize);

      // 9. Animation Loop
      const clock = new THREE.Clock();

      const animate = () => {
        if (isDisposed || !renderer) return;
        animationFrameId = requestAnimationFrame(animate);
        const elapsedTime = clock.getElapsedTime();

        scrollYProgress += (targetScrollY - scrollYProgress) * 0.08;
        planetGroup.rotation.y += (targetRotationY + scrollYProgress - planetGroup.rotation.y) * 0.05 + 0.0035;
        planetGroup.rotation.x += (targetRotationX + scrollYProgress * 0.35 - planetGroup.rotation.x) * 0.05;

        planetGroup.position.y = Math.sin(elapsedTime * 0.7) * 0.12 - ((scrollYProgress * 0.4) % 3);
        cloudsMesh.rotation.y += 0.004;
        ringMesh.rotation.z += 0.002;
        outerRingMesh.rotation.z -= 0.0015;
        particles.rotation.y = elapsedTime * 0.02 + scrollYProgress * 0.5;

        satellites.forEach((sat, idx) => {
          const speed = 0.8 + idx * 0.25;
          const orbitRadius = 3.2 + (idx % 3) * 0.5;
          const angle = elapsedTime * speed + (idx * Math.PI) / 3;
          sat.position.x = Math.cos(angle) * orbitRadius;
          sat.position.z = Math.sin(angle) * orbitRadius;
          sat.position.y = Math.sin(angle * 1.5) * 0.75;
        });

        // Dynamic Sound-reactivity from refs
        const currentAudio = audioAnalysisRef.current;
        const currentBroadcasting = isBroadcastingRef.current;
        const currentListening = isListeningRef.current;
        const energy = currentAudio?.overall || 0;
        const bassEnergy = currentAudio?.bass || 0;

        if (currentBroadcasting || currentListening || energy > 0.05) {
          atmosMat.uniforms.uIntensity.value = 1.3 + energy * 1.6;
          ringMat.opacity = 0.35 + energy * 0.4;
          cloudsMat.opacity = 0.2 + energy * 0.25;
          planetMesh.scale.setScalar(1 + bassEnergy * 0.06);
        } else {
          atmosMat.uniforms.uIntensity.value = 1.2;
          ringMat.opacity = 0.35;
          cloudsMat.opacity = 0.18;
          planetMesh.scale.setScalar(1);
        }

        renderer.render(scene, camera);
      };

      animate();

      return () => {
        isDisposed = true;
        cancelAnimationFrame(animationFrameId);
        window.removeEventListener('mousemove', handlePointerMove);
        window.removeEventListener('touchmove', handlePointerMove);
        window.removeEventListener('scroll', handleScroll, { capture: true } as any);
        window.removeEventListener('resize', handleResize);

        planetGeo.dispose();
        planetMat.dispose();
        planetTexture.dispose();
        cloudsGeo.dispose();
        cloudsMat.dispose();
        atmosGeo.dispose();
        atmosMat.dispose();
        ringGeo.dispose();
        ringMat.dispose();
        outerRingGeo.dispose();
        outerRingMat.dispose();
        particleGeo.dispose();
        particleMat.dispose();

        satellites.forEach((s) => {
          s.geometry.dispose();
          (s.material as THREE.Material).dispose();
        });

        if (renderer) {
          renderer.dispose();
          if (renderer.domElement && container.contains(renderer.domElement)) {
            container.removeChild(renderer.domElement);
          }
        }
      };
    } catch (err) {
      console.warn("Planet3D WebGL initialization skipped or failed gracefully:", err);
      return () => {
        isDisposed = true;
      };
    }
  }, []); // Run ONCE on mount; state updates are read safely through refs

  return (
    <div
      ref={mountRef}
      className={`fixed inset-0 pointer-events-none overflow-hidden select-none z-0 ${className}`}
      aria-hidden="true"
    />
  );
};
