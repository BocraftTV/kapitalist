# Nix flake: reproducible dev shell and an extra CI check next to test.yml.
#   nix develop        Node 24 and npm, then the usual npm scripts
#   nix flake check    build, typecheck, tests, format check and smoke test in the Nix sandbox
#   nix build          production server (dist) with its runtime dependencies, started via bin/kapitalist
# Dependencies come straight from package-lock.json (importNpmLock), so npm updates need no hash changes here.
# The Playwright layout test needs a browser and stays in test.yml.
{
  description = "Kapitalist: turn-based economy board game as a web app";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});

      # Flakes copy only git-tracked files; the flake files themselves stay out so editing them rebuilds nothing.
      src = nixpkgs.lib.fileset.toSource {
        root = ./.;
        fileset = nixpkgs.lib.fileset.difference ./. (
          nixpkgs.lib.fileset.unions [
            ./flake.nix
            (nixpkgs.lib.fileset.maybeMissing ./flake.lock)
          ]
        );
      };

      common =
        pkgs: extra:
        pkgs.buildNpmPackage (
          {
            nodejs = pkgs.nodejs_24;
            inherit src;
            npmDeps = pkgs.importNpmLock { npmRoot = src; };
            npmConfigHook = pkgs.importNpmLock.npmConfigHook;
            # As in the Dockerfile and test.yml: no package needs an install script.
            npmFlags = [ "--ignore-scripts" ];
            dontNpmRebuild = true;
            npmBuildScript = "build";
            # Workspace-local bins (e.g. svelte-check) keep /usr/bin/env shebangs, which the sandbox lacks.
            preBuild = "patchShebangs --build apps/*/node_modules packages/*/node_modules";
          }
          // extra
        );
    in
    {
      packages = forAllSystems (pkgs: {
        default = common pkgs {
          pname = "kapitalist";
          version = "0.0.0";
          installPhase = ''
            runHook preInstall
            npm prune --omit=dev --ignore-scripts
            mkdir -p $out/lib/kapitalist $out/bin
            cp -r package.json node_modules packages apps $out/lib/kapitalist/
            makeWrapper ${pkgs.nodejs_24}/bin/node $out/bin/kapitalist \
              --add-flags $out/lib/kapitalist/apps/server/dist/index.js
            runHook postInstall
          '';
          nativeBuildInputs = [ pkgs.makeWrapper ];
          meta.mainProgram = "kapitalist";
        };
      });

      checks = forAllSystems (pkgs: {
        build = self.packages.${pkgs.stdenv.hostPlatform.system}.default;
        ci = common pkgs {
          pname = "kapitalist-ci";
          version = "0.0.0";
          doCheck = true;
          checkPhase = ''
            runHook preCheck
            npm run typecheck
            npm test
            npm run format:check
            npm run smoke
            runHook postCheck
          '';
          installPhase = "touch $out";
        };
      });

      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell { packages = [ pkgs.nodejs_24 ]; };
      });

      formatter = forAllSystems (pkgs: pkgs.nixfmt);
    };
}
