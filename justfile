set shell := ["bash", "-cu"]

_default:
    @just --list --unsorted

# Open Claude Code with the mod loaded from this folder; extra flags pass through
dev *args:
    @claude --plugin-dir . {{ args }}

# Run the mod's tests
test:
    @claude plugin test .

# Validate the manifests and the hooks module
validate *args:
    @claude plugin validate . {{ args }}
