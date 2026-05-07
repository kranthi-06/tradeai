import cv2
import numpy as np
import argparse

def detect_support_resistance(image_path, output_path="sr_output.jpg"):
    print(f"Analyzing {image_path} for Support/Resistance lines...")
    
    # 1. Load image
    img = cv2.imread(image_path)
    if img is None:
        print("Error: Could not load image.")
        return
        
    # 2. Preprocess (grayscale, blur, edge detection)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blurred, 50, 150, apertureSize=3)
    
    # 3. Detect horizontal lines using Hough Line Transform
    # rho=1, theta=pi/180, threshold, minLineLength, maxLineGap
    lines = cv2.HoughLinesP(edges, 1, np.pi/180, threshold=100, minLineLength=200, maxLineGap=20)
    
    sr_lines = []
    if lines is not None:
        for line in lines:
            x1, y1, x2, y2 = line[0]
            # Keep only horizontal or nearly horizontal lines
            if abs(y1 - y2) < 5:
                # Store the average Y coordinate as the line's position
                y_pos = (y1 + y2) // 2
                sr_lines.append(y_pos)
                
    # 4. Filter close lines (cluster them to find dominant support/resistance levels)
    # Sort the lines by Y position
    sr_lines.sort()
    
    clusters = []
    if sr_lines:
        current_cluster = [sr_lines[0]]
        for i in range(1, len(sr_lines)):
            # If the line is within 20 pixels of the current cluster, add it
            if sr_lines[i] - sr_lines[i-1] < 20:
                current_cluster.append(sr_lines[i])
            else:
                # Finish current cluster and start a new one
                clusters.append(int(np.mean(current_cluster)))
                current_cluster = [sr_lines[i]]
        clusters.append(int(np.mean(current_cluster)))
        
    # 5. Draw the clustered support/resistance lines
    width = img.shape[1]
    for y_pos in clusters:
        # Draw horizontal line across the entire image
        cv2.line(img, (0, y_pos), (width, y_pos), (0, 255, 255), 2)
        cv2.putText(img, f"S/R Level", (10, y_pos - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 255), 1)

    print(f"Detected {len(clusters)} Support/Resistance levels.")
    
    # Save the output
    cv2.imwrite(output_path, img)
    print(f"Saved visualization to {output_path}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Detect Support/Resistance using OpenCV")
    parser.add_argument("--source", type=str, required=True, help="Path to input chart image")
    parser.add_argument("--output", type=str, default="sr_output.jpg", help="Path to save output image")
    
    args = parser.parse_args()
    detect_support_resistance(args.source, args.output)
