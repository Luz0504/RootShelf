'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRootShelf } from '../context/RootShelfContext';
import {
  BurgerMenuIcon,
  NotificationBellIcon,
  SearchIcon,
  UserIcon,
  RootShelfLogo,
} from './Icons';

export function Header() {
  const router = useRouter();
  const {
    isAuthenticated,
    currentUser,
    logout,
    setShowAuthPrompt,
    searchQuery,
    setSearchQuery,
    isPremium,
    planTier,
    isLoadingSubscription,
    subscriptionError,
  } = useRootShelf();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMenuMounted, setIsMenuMounted] = useState(false);
  const [isMenuVisible, setIsMenuVisible] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const notificationsRef = useRef(null);

  // Manage smooth mount + enter/exit transitions for the navigation drawer
  useEffect(() => {
    let raf1 = null;
    let raf2 = null;
    let unmountTimer = null;

    if (isMenuOpen) {
      setIsMenuMounted(true);
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsMenuVisible(true);
        });
      });
    } else {
      setIsMenuVisible(false);
      unmountTimer = window.setTimeout(() => {
        setIsMenuMounted(false);
      }, 270);
    }

    return () => {
      if (raf1 !== null) window.cancelAnimationFrame(raf1);
      if (raf2 !== null) window.cancelAnimationFrame(raf2);
      if (unmountTimer !== null) window.clearTimeout(unmountTimer);
    };
  }, [isMenuOpen]);

  // Lock background scroll while drawer is open & close on Escape
  useEffect(() => {
    if (!isMenuMounted) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    if (isMenuOpen) {
      document.body.style.overflow = 'hidden';
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isMenuMounted, isMenuOpen]);

  // Close notifications popover on outside click or Escape
  useEffect(() => {
    if (!showNotifications) return undefined;

    const handleMouseDown = (e) => {
      if (notificationsRef.current && !notificationsRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowNotifications(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showNotifications]);

  const handleProtectedNavigation = (path) => {
    setIsMenuOpen(false);
    if (!isAuthenticated) {
      setShowAuthPrompt(true);
    } else {
      router.push(path);
    }
  };

  const handleLogout = () => {
    setIsMenuOpen(false);
    logout();
    router.push('/');
  };

  const handleSearchSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setIsMenuOpen(false);
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      router.push('/');
    }
  };

  const drawerStaggerClass = `transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
    isMenuVisible ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-3'
  }`;

  const getDrawerStaggerStyle = (step) =>
    isMenuVisible
      ? { transitionDelay: `${30 + step * 24}ms` }
      : { transitionDelay: '0ms' };

  return (
    <>
      {/* Top Navbar: Clean, modern, balanced layout with brand colors */}
      <header className="sticky top-0 z-40 bg-[#134038] text-white h-14 md:h-16 px-3 sm:px-4 md:px-8 flex items-center justify-between border-b border-[#0d2a25] shadow-xs">
        {/* Left: Burger menu trigger + RootShelf Logo */}
        <div className="flex items-center gap-2 sm:gap-4 md:gap-6 shrink-0">
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className="w-10 h-10 -ml-1 sm:ml-0 rounded-lg flex items-center justify-center text-white hover:text-[#F9B233] hover:bg-white/10 active:scale-95 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9B233] cursor-pointer"
            title={isMenuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
            aria-label={isMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={isMenuOpen}
            aria-controls="rootshelf-nav-drawer"
          >
            <BurgerMenuIcon isOpen={isMenuOpen} className="w-6 h-6 text-white" />
          </button>

          <Link
            href="/"
            className="flex items-center rounded-md hover:opacity-90 active:scale-[0.98] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9B233] cursor-pointer"
            title="RootShelf - Inicio"
          >
            <RootShelfLogo className="h-7 sm:h-7.5 md:h-8.5 w-auto" />
          </Link>
        </div>

        {/* Center: Search input - ONLY ON DESKTOP & TABLET (hidden on mobile as requested) */}
        <div className="hidden md:flex flex-1 max-w-xl mx-6 lg:mx-10">
          <form onSubmit={handleSearchSubmit} className="relative w-full flex items-center">
            <div className="absolute left-3 text-gray-500 pointer-events-none flex items-center">
              <SearchIcon className="w-4 h-4 text-gray-600" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar historias, autores o géneros..."
              className="w-full h-9 pl-9 pr-8 rounded-lg bg-white text-gray-900 placeholder-gray-500 text-sm focus:outline-none border-0 focus:ring-2 focus:ring-[#F9B233] transition-all duration-150 shadow-inner"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 rounded-md text-gray-400 hover:text-gray-700 text-xs font-bold p-1 cursor-pointer"
                title="Limpiar búsqueda"
              >
                ✕
              </button>
            )}
          </form>
        </div>

        {/* Right Actions: Notifications & User profile */}
        <div className="flex items-center gap-1 sm:gap-2 md:gap-3 shrink-0">
          {/* Notifications Button */}
          <div ref={notificationsRef} className="relative">
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  setShowAuthPrompt(true);
                } else {
                  setShowNotifications((prev) => !prev);
                }
              }}
              className="w-10 h-10 rounded-lg flex items-center justify-center text-white hover:text-[#F9B233] hover:bg-white/10 active:scale-95 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9B233] cursor-pointer"
              title="Notificaciones"
              aria-label="Notificaciones"
              aria-expanded={showNotifications}
            >
              <NotificationBellIcon className="w-5 h-5" />
            </button>
            {showNotifications && isAuthenticated && (
              <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-32px)] rounded-[10px] bg-white text-gray-800 shadow-xl border border-gray-300 p-3 z-50">
                <div className="text-xs font-bold text-[#134038] mb-2 uppercase tracking-wide border-b border-gray-200 pb-1.5 flex items-center justify-between">
                  <span>Notificaciones</span>
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="rounded-md text-gray-400 hover:text-black font-bold text-xs p-0.5 cursor-pointer"
                    aria-label="Cerrar notificaciones"
                  >
                    ✕
                  </button>
                </div>
                <p className="text-xs text-gray-600 py-2">No tienes notificaciones pendientes.</p>
              </div>
            )}
          </div>

          {/* User Profile Slot: Desktop shows username, mobile shows direct icon/avatar */}
          {isAuthenticated ? (
            <Link
              href="/profile"
              className="flex items-center gap-2 h-10 px-1.5 sm:px-2.5 rounded-lg text-white hover:text-[#F9B233] hover:bg-white/10 active:scale-95 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9B233] cursor-pointer"
              title={`Perfil de ${currentUser.username}`}
              aria-label="Mi Perfil"
            >
              {currentUser?.avatar ? (
                <div className="w-7 h-7 rounded-full overflow-hidden border border-white/50 shrink-0">
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.username}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="w-7 h-7 rounded-md bg-[#A3195B] flex items-center justify-center text-white text-xs font-bold shrink-0">
                  {currentUser.username ? currentUser.username[0].toUpperCase() : 'U'}
                </div>
              )}
              <span className="text-xs font-semibold tracking-wide hidden lg:inline max-w-[120px] truncate">
                {currentUser.username}
              </span>
            </Link>
          ) : (
            <Link
              href="/register"
              className="h-8 md:h-9 px-2.5 sm:px-3.5 rounded-lg bg-[#A3195B] hover:bg-[#8e154f] active:scale-[0.98] text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all duration-150 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9B233] cursor-pointer shrink-0"
              title="Iniciar sesión en RootShelf"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Iniciar sesión</span>
              <span className="sm:hidden">Ingresar</span>
            </Link>
          )}
        </div>
      </header>

      {/* Mobile, Tablet & Desktop Drawer Menu with smooth enter/exit & staggered reveal */}
      {isMenuMounted && (
        <div
          id="rootshelf-nav-drawer"
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación"
        >
          {/* Backdrop with smooth fade in/out */}
          <div
            className={`fixed inset-0 bg-black/60 transition-opacity duration-250 ease-out motion-reduce:transition-none ${
              isMenuVisible ? 'opacity-100' : 'opacity-0'
            }`}
            onClick={() => setIsMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Drawer container: Smooth slide-in/slide-out & subtle outer right-edge radius */}
          <div
            className={`relative w-80 max-w-[85vw] rounded-r-[10px] bg-white text-gray-800 shadow-2xl z-50 flex flex-col h-full border-r-2 border-[#134038] overflow-hidden transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isMenuVisible ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            {/* Drawer Top Header: Logo + Animated Burger/Close Button */}
            <div className="p-3.5 sm:p-4 bg-[#134038] text-white flex items-center justify-between shrink-0 border-b border-[#0d2a25]">
              <Link
                href="/"
                onClick={() => setIsMenuOpen(false)}
                className="flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9B233]"
              >
                <RootShelfLogo className="h-7 w-auto" />
              </Link>
              <button
                type="button"
                onClick={() => setIsMenuOpen(false)}
                className="w-10 h-10 rounded-lg flex items-center justify-center text-white hover:text-[#F9B233] hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
                aria-label="Cerrar menú"
                title="Cerrar menú"
              >
                <BurgerMenuIcon isOpen={isMenuVisible} className="w-6 h-6 text-white" />
              </button>
            </div>

            {/* Scrollable Drawer Body */}
            <div className="flex-1 overflow-y-auto divide-y divide-gray-200">
              {/* Main Navigation Links */}
              <nav className="p-3 space-y-1">
                <div
                  style={getDrawerStaggerStyle(0)}
                  className={`px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 ${drawerStaggerClass}`}
                >
                  Explorar y Lectura
                </div>

                <button
                  type="button"
                  style={getDrawerStaggerStyle(1)}
                  onClick={() => {
                    router.push('/');
                    setIsMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-gray-800 hover:bg-[#EFEFEF] hover:text-[#A3195B] active:bg-gray-200 cursor-pointer flex items-center justify-between ${drawerStaggerClass}`}
                >
                  <span>Inicio / Catálogo</span>
                </button>

                <button
                  type="button"
                  style={getDrawerStaggerStyle(2)}
                  onClick={() => {
                    if (!isAuthenticated) {
                      setIsMenuOpen(false);
                      setShowAuthPrompt(true);
                    } else {
                      router.push('/profile?tab=leidos');
                      setIsMenuOpen(false);
                    }
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-gray-800 hover:bg-[#EFEFEF] hover:text-[#A3195B] active:bg-gray-200 cursor-pointer flex items-center justify-between ${drawerStaggerClass}`}
                >
                  <span>Favoritos y Leídos</span>
                  {!isAuthenticated && <span className="text-[10px] text-gray-400">🔒</span>}
                </button>

                <button
                  type="button"
                  style={getDrawerStaggerStyle(3)}
                  onClick={() => {
                    router.push('/premium');
                    setIsMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-bold text-[#134038] hover:bg-[#F9B233]/20 active:bg-[#F9B233]/30 cursor-pointer flex items-center justify-between ${drawerStaggerClass}`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="text-[#F9B233]">★</span>
                    <span>RootShelf Premium</span>
                  </span>
                  {isAuthenticated && isPremium ? (
                    <span className="rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-950 bg-[#F9B233] px-2 py-0.5">
                      Activo
                    </span>
                  ) : (
                    <span className="rounded-md text-[10px] font-bold uppercase tracking-wider text-white bg-[#A3195B] px-2 py-0.5">
                      Planes
                    </span>
                  )}
                </button>
              </nav>

              {/* Writing & Workspace Section */}
              <div className="p-3 space-y-1">
                <div
                  style={getDrawerStaggerStyle(4)}
                  className={`px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 ${drawerStaggerClass}`}
                >
                  Creación y Escritura
                </div>

                <button
                  type="button"
                  style={getDrawerStaggerStyle(5)}
                  onClick={() => {
                    if (!isAuthenticated) {
                      setIsMenuOpen(false);
                      setShowAuthPrompt(true);
                    } else {
                      router.push('/stories/create');
                      setIsMenuOpen(false);
                    }
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#A3195B] hover:bg-[#A3195B]/10 active:bg-[#A3195B]/20 cursor-pointer flex items-center justify-between ${drawerStaggerClass}`}
                >
                  <span>+ Crear Nueva Historia</span>
                </button>

                <button
                  type="button"
                  style={getDrawerStaggerStyle(6)}
                  onClick={() => {
                    router.push('/profile?tab=escritos');
                    setIsMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-gray-800 hover:bg-[#EFEFEF] hover:text-[#A3195B] active:bg-gray-200 cursor-pointer flex items-center justify-between ${drawerStaggerClass}`}
                >
                  <span>Mis Historias Escritas</span>
                  {!isAuthenticated && <span className="text-[10px] text-gray-400">🔒</span>}
                </button>

                <button
                  type="button"
                  style={getDrawerStaggerStyle(7)}
                  onClick={() => {
                    router.push('/profile?tab=trabajo');
                    setIsMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-gray-800 hover:bg-[#EFEFEF] hover:text-[#A3195B] active:bg-gray-200 cursor-pointer flex items-center justify-between ${drawerStaggerClass}`}
                >
                  <span>Área de Trabajo</span>
                  {!isAuthenticated && <span className="text-[10px] text-gray-400">🔒</span>}
                </button>
              </div>

              {/* Lore Workshop Section */}
              <div className="p-3 space-y-1">
                <div
                  style={getDrawerStaggerStyle(8)}
                  className={`px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 ${drawerStaggerClass}`}
                >
                  Taller de Lore
                </div>

                <button
                  type="button"
                  style={getDrawerStaggerStyle(9)}
                  onClick={() => handleProtectedNavigation('/characters')}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm text-gray-700 hover:bg-[#EFEFEF] hover:text-[#134038] active:bg-gray-200 cursor-pointer flex items-center justify-between ${drawerStaggerClass}`}
                >
                  <span>Personajes</span>
                  {!isAuthenticated && <span className="text-[10px] text-gray-400">🔒</span>}
                </button>

                <button
                  type="button"
                  style={getDrawerStaggerStyle(10)}
                  onClick={() => handleProtectedNavigation('/places')}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm text-gray-700 hover:bg-[#EFEFEF] hover:text-[#134038] active:bg-gray-200 cursor-pointer flex items-center justify-between ${drawerStaggerClass}`}
                >
                  <span>Lugares</span>
                  {!isAuthenticated && <span className="text-[10px] text-gray-400">🔒</span>}
                </button>

                <button
                  type="button"
                  style={getDrawerStaggerStyle(11)}
                  onClick={() => handleProtectedNavigation('/objects')}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm text-gray-700 hover:bg-[#EFEFEF] hover:text-[#134038] active:bg-gray-200 cursor-pointer flex items-center justify-between ${drawerStaggerClass}`}
                >
                  <span>Objetos</span>
                  {!isAuthenticated && <span className="text-[10px] text-gray-400">🔒</span>}
                </button>
              </div>
            </div>

            {/* User Session Footer inside Drawer */}
            <div
              style={getDrawerStaggerStyle(12)}
              className={`p-4 border-t border-gray-300 bg-gray-50 space-y-3 shrink-0 ${drawerStaggerClass}`}
            >
              {isAuthenticated ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    {currentUser?.avatar ? (
                      <div className="w-8 h-8 rounded-full overflow-hidden border border-gray-300 shrink-0">
                        <img
                          src={currentUser.avatar}
                          alt={currentUser.username}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-md bg-[#A3195B] flex items-center justify-center text-white text-xs font-bold shrink-0">
                        {currentUser.username ? currentUser.username[0].toUpperCase() : 'U'}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-gray-900 truncate">
                          {currentUser.username}
                        </span>
                        {isLoadingSubscription && !planTier ? (
                          <span className="rounded-md px-1.5 py-0.5 bg-gray-200 text-gray-600 text-[9px] font-semibold uppercase tracking-wider shrink-0">
                            ...
                          </span>
                        ) : subscriptionError ? (
                          <span className="rounded-md px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[9px] font-semibold uppercase tracking-wider shrink-0">
                            !
                          </span>
                        ) : isPremium ? (
                          <span className="rounded-md px-1.5 py-0.5 bg-[#F9B233] text-gray-950 text-[9px] font-bold uppercase tracking-wider shrink-0">
                            ★ Premium
                          </span>
                        ) : (
                          <span className="rounded-md px-1.5 py-0.5 bg-gray-200 text-gray-700 text-[9px] font-semibold uppercase tracking-wider shrink-0">
                            Free
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-gray-500 truncate">
                        {currentUser.status || 'En línea'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        router.push('/profile?tab=plan');
                      }}
                      className="py-2 px-1 rounded-lg bg-white border border-[#134038] text-[#134038] hover:bg-[#134038]/10 text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer text-center truncate"
                    >
                      Mi Plan
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="py-2 px-1 rounded-lg bg-[#A3195B] hover:bg-[#8d144e] active:scale-[0.98] text-white text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer text-center truncate"
                    >
                      Salir
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-gray-600">
                    Modo visitante activo. Iniciá sesión para publicar y guardar historias.
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      router.push('/register');
                    }}
                    className="w-full py-2.5 px-3 rounded-lg bg-[#134038] hover:bg-[#0e2c26] active:scale-[0.98] text-white text-xs font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer text-center shadow-xs"
                  >
                    Iniciar sesión / Registrarse
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
