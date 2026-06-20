import matplotlib.pyplot as plt
import numpy as np

# Set design aesthetic style
plt.style.use('seaborn-v0_8-darkgrid' if 'seaborn-v0_8-darkgrid' in plt.style.available else 'default')
fig, ax = plt.subplots(figsize=(10, 6), facecolor='#0f172a') # Dark slate background
ax.set_facecolor('#1e293b') # Darker slate for plot area

# Simulated loss metrics over 50 epochs
epochs = np.arange(1, 51)
# Training loss decays exponentially to ~0.05
train_loss = 1.2 * np.exp(-epochs / 12) + 0.05 + np.random.normal(0, 0.005, 50)
# Validation loss decays, but starts showing slight overfitting after epoch 35
val_loss = 1.2 * np.exp(-epochs / 10) + 0.15 + np.random.normal(0, 0.008, 50)
for i in range(35, 50):
    val_loss[i] += 0.005 * (i - 35) # simulate minor validation loss increase (overfitting)

# Plot curves with premium neon colors
ax.plot(epochs, train_loss, label='Training Loss', color='#ec4899', linewidth=2.5, marker='o', markersize=4) # Neon Magenta
ax.plot(epochs, val_loss, label='Validation Loss', color='#10b981', linewidth=2.5, marker='s', markersize=4) # Neon Green

# Titles & Labels
ax.set_title('Model Loss Analysis during Training', fontsize=16, fontweight='bold', color='#f8fafc', pad=15)
ax.set_xlabel('Epochs', fontsize=12, color='#94a3b8', labelpad=10)
ax.set_ylabel('Loss Value', fontsize=12, color='#94a3b8', labelpad=10)

# Styling ticks, grid, and borders
ax.tick_params(colors='#94a3b8', labelsize=10)
ax.grid(True, linestyle='--', alpha=0.3, color='#475569')

# Legend styling
legend = ax.legend(facecolor='#0f172a', edgecolor='#475569', labelcolor='#f8fafc', loc='upper right', framealpha=0.9)
for text in legend.get_texts():
    text.fontweight = 'semibold'

# Set bounds
ax.set_ylim(-0.02, 1.4)
ax.set_xlim(0, 52)

# Save the plot image
plt.tight_layout()
output_path = 'loss_plot.png'
plt.savefig(output_path, dpi=300, facecolor=fig.get_facecolor(), edgecolor='none')
print(f"Graph successfully generated and saved to {output_path}")
