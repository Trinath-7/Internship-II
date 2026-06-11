import React, { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { PerspectiveCamera, Box, Torus, Cylinder, Stars, Center, Text3D, Float, MeshReflectorMaterial, Trail } from '@react-three/drei';
import * as THREE from 'three';

function Car({ color, startPos, speed, direction }) {
  const mesh = useRef();
  
  useFrame((state, delta) => {
    if (mesh.current) {
      mesh.current.position.x += speed * direction * delta * 20;
      
      // Wrap around logic
      if (direction === 1 && mesh.current.position.x > 50) {
        mesh.current.position.x = -50;
      } else if (direction === -1 && mesh.current.position.x < -50) {
        mesh.current.position.x = 50;
      }
    }
  });

  return (
    <group ref={mesh} position={startPos}>
      <Box args={[3, 1, 1.5]} position={[0, 0.5, 0]}>
        <meshStandardMaterial color={color} roughness={0.1} metalness={0.8} />
      </Box>
      {/* Headlights */}
      <pointLight
        position={[direction * 1.6, 0.5, 0.5]}
        intensity={2}
        distance={5}
        color="#ffffff"
      />
      <pointLight
        position={[direction * 1.6, 0.5, -0.5]}
        intensity={2}
        distance={5}
        color="#ffffff"
      />
      {/* Taillights */}
      <pointLight
        position={[-direction * 1.6, 0.5, 0.5]}
        intensity={1}
        distance={3}
        color="#ff0000"
      />
      <pointLight
        position={[-direction * 1.6, 0.5, -0.5]}
        intensity={1}
        distance={3}
        color="#ff0000"
      />
      {/* AI Cyber-Scanner Visualization Enhancement */}
      <Float speed={3} rotationIntensity={1.5} floatIntensity={0.8}>
        <group position={[0, 2.5, 0]}>
          <Torus args={[1.2, 0.02, 16, 32]} rotation={[Math.PI / 2, 0, 0]}>
            <meshBasicMaterial color={color} wireframe opacity={0.5} transparent />
          </Torus>
          <Cylinder args={[0.05, 1.2, 2, 16]} position={[0, -1, 0]}>
            <meshStandardMaterial color={color} opacity={0.08} transparent emissive={color} emissiveIntensity={2} />
          </Cylinder>
        </group>
      </Float>
    </group>
  );
}

function Road() {
  return (
    <group>
      {/* Main Road Surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[150, 20]} />
        <MeshReflectorMaterial
          blur={[300, 100]}
          resolution={1024}
          mixBlur={1}
          mixStrength={40}
          roughness={1}
          depthScale={1.2}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#101010"
          metalness={0.5}
        />
      </mesh>
      
      {/* Road Dividers / Marking Lines */}
      {Array.from({ length: 20 }).map((_, i) => (
        <Box key={i} args={[3, 0.01, 0.2]} position={[-50 + i * 10, 0, 0]}>
          <meshBasicMaterial color="#ffffff" opacity={0.8} transparent />
        </Box>
      ))}
      
      {/* Neon Road Edge */}
      <Box args={[150, 0.1, 0.2]} position={[0, 0, 10]}>
        <meshBasicMaterial color="#06b6d4" />
      </Box>
      <Box args={[150, 0.1, 0.2]} position={[0, 0, -10]}>
        <meshBasicMaterial color="#06b6d4" />
      </Box>
    </group>
  );
}

function SceneContent() {
  const cars = useMemo(() => {
    const items = [];
    const colors = ['#06b6d4', '#8b5cf6', '#f59e0b', '#ec4899', '#ef4444'];
    
    // Lane 1 (Right to Left)
    for (let i = 0; i < 5; i++) {
      items.push({
        id: `l1-${i}`,
        color: colors[Math.floor(Math.random() * colors.length)],
        startPos: [(Math.random() * 80) - 40, 0, 3],
        speed: 0.5 + Math.random() * 0.5,
        direction: -1
      });
    }
    // Lane 2 (Left to Right)
    for (let i = 0; i < 5; i++) {
      items.push({
        id: `l2-${i}`,
        color: colors[Math.floor(Math.random() * colors.length)],
        startPos: [(Math.random() * 80) - 40, 0, -3],
        speed: 0.4 + Math.random() * 0.6,
        direction: 1
      });
    }
    return items;
  }, []);

  return (
    <>
      <ambientLight intensity={0.2} />
      <directionalLight position={[10, 20, 10]} intensity={0.5} castShadow />
      <fog attach="fog" args={['#070a13', 10, 60]} />
      <Stars radius={100} depth={50} count={2000} factor={4} saturation={0} fade speed={1} />
      
      <Road />
      
      {cars.map(car => (
        <Car key={car.id} {...car} />
      ))}
    </>
  );
}

export default function Traffic3D() {
  return (
    <div style={{ width: '100%', height: '100%', background: '#070a13' }}>
      <Canvas shadows camera={{ position: [0, 15, 25], fov: 45 }}>
        <SceneContent />
      </Canvas>
    </div>
  );
}
